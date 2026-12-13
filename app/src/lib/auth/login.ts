import { asc, eq } from "drizzle-orm";
import { getDb } from "../../db/client";
import { auditLog, users } from "../../db/schema";
import { afterFailure, afterSuccess, isLocked, minutesLeft } from "./lockout";
import { checkPin, hashPin, PIN_PATTERN, weakPinReason } from "./pin";
import { pepper, revokeOtherSessions, startSession } from "./session";

export type LoginResult = { ok: true; mustChangePin: boolean } | { ok: false; error: string };

async function adminUser() {
  const db = await getDb();
  return { db, user: await db.select().from(users).orderBy(asc(users.createdAt)).get() };
}

export async function loginWithPin(pin: string): Promise<LoginResult> {
  const { db, user } = await adminUser();
  if (!user || !user.active) return { ok: false, error: "관리자 계정이 준비되지 않았습니다" };
  if (isLocked(user)) return { ok: false, error: `잠시 후 다시 시도해 주세요 (약 ${minutesLeft(user)}분 뒤)` };
  if (!PIN_PATTERN.test(pin)) return { ok: false, error: "번호는 숫자 6자리입니다" };

  const ok = await checkPin(pin, user.pinHash, await pepper());
  if (!ok) {
    const next = afterFailure(user);
    await db.update(users).set(next).where(eq(users.id, user.id));
    await db.insert(auditLog).values({ userId: user.id, action: next.lockedUntil ? "login.locked" : "login.fail" });
    return { ok: false, error: next.lockedUntil ? "5번 틀려 15분간 잠겼습니다" : "번호가 맞지 않습니다" };
  }
  await db.update(users).set(afterSuccess()).where(eq(users.id, user.id));
  await db.insert(auditLog).values({ userId: user.id, action: "login.ok" });
  await startSession(user.id);
  return { ok: true, mustChangePin: user.mustChangePin };
}

export async function changePin(userId: string, current: string, next: string, confirm: string): Promise<string | null> {
  const weak = weakPinReason(next);
  if (weak) return weak;
  if (next !== confirm) return "새 번호 확인이 다릅니다";
  const db = await getDb();
  const user = await db.select().from(users).where(eq(users.id, userId)).get();
  if (!user) return "계정을 찾을 수 없습니다";
  if (isLocked(user)) return `잠시 후 다시 시도해 주세요 (약 ${minutesLeft(user)}분 뒤)`;
  if (!(await checkPin(current, user.pinHash, await pepper()))) {
    const f = afterFailure(user);
    await db.update(users).set(f).where(eq(users.id, userId));
    await db.insert(auditLog).values({ userId, action: "pin.change.fail" });
    return "현재 번호가 맞지 않습니다";
  }
  await db.update(users).set({ pinHash: await hashPin(next, await pepper()), mustChangePin: false, ...afterSuccess() }).where(eq(users.id, userId));
  await db.insert(auditLog).values({ userId, action: "pin.change" });
  await revokeOtherSessions(userId);
  return null;
}
