import { getDb } from "../../db/client";
import { C } from "../../db/schema";
import { audit } from "../../server/audit";
import type { Doc, Store } from "../../server/store";
import { afterFailure, afterSuccess, isLocked, minutesLeft } from "./lockout";
import { checkPin, hashPin, PIN_PATTERN, weakPinReason } from "./pin";
import { pepper, revokeOtherSessions, startSession } from "./session";

export type LoginResult = { ok: true; mustChangePin: boolean } | { ok: false; error: string };

/** 관리자 계정은 하나뿐(users/admin-1) */
export const ADMIN_ID = "admin-1";

async function adminUser(): Promise<{ db: Store; user: Doc | undefined }> {
  const db = await getDb();
  return { db, user: await db.get(C.users, ADMIN_ID) };
}

export async function loginWithPin(pin: string): Promise<LoginResult> {
  const { db, user } = await adminUser();
  if (!user || user.active === false) return { ok: false, error: "관리자 계정이 준비되지 않았습니다" };
  const state = { pinFails: user.pinFails ?? 0, lockedUntil: user.lockedUntil ?? null };
  if (isLocked(state)) return { ok: false, error: `잠시 후 다시 시도해 주세요 (약 ${minutesLeft(state)}분 뒤)` };
  if (!PIN_PATTERN.test(pin)) return { ok: false, error: "번호는 숫자 6자리입니다" };

  const ok = await checkPin(pin, user.pinHash ?? null, await pepper());
  if (!ok) {
    const next = afterFailure(state);
    await db.merge(C.users, user.id, next);
    await audit(db, user.id, next.lockedUntil ? "login.locked" : "login.fail");
    return { ok: false, error: next.lockedUntil ? "5번 틀려 15분간 잠겼습니다" : "번호가 맞지 않습니다" };
  }
  await db.merge(C.users, user.id, afterSuccess());
  await audit(db, user.id, "login.ok");
  await startSession(user.id);
  return { ok: true, mustChangePin: user.mustChangePin !== false };
}

export async function changePin(userId: string, current: string, next: string, confirm: string): Promise<string | null> {
  const weak = weakPinReason(next);
  if (weak) return weak;
  if (next !== confirm) return "새 번호 확인이 다릅니다";
  const db = await getDb();
  const user = await db.get(C.users, userId);
  if (!user) return "계정을 찾을 수 없습니다";
  const state = { pinFails: user.pinFails ?? 0, lockedUntil: user.lockedUntil ?? null };
  if (isLocked(state)) return `잠시 후 다시 시도해 주세요 (약 ${minutesLeft(state)}분 뒤)`;
  if (!(await checkPin(current, user.pinHash ?? null, await pepper()))) {
    await db.merge(C.users, userId, afterFailure(state));
    await audit(db, userId, "pin.change.fail");
    return "현재 번호가 맞지 않습니다";
  }
  await db.merge(C.users, userId, { pinHash: await hashPin(next, await pepper()), mustChangePin: false, ...afterSuccess() });
  await audit(db, userId, "pin.change");
  await revokeOtherSessions(userId);
  return null;
}
