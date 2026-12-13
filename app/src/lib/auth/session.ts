import { and, eq, isNull } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { getDb, getEnv } from "../../db/client";
import { sessions, users } from "../../db/schema";
import { hashSecret, randomToken } from "./crypto";

export const SESSION_COOKIE = "church_session";
const DAY = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30; // 최대 유지
const IDLE_DAYS = 14; // 이 기간 안 쓰면 만료
const TOUCH_INTERVAL_MS = 60 * 60 * 1000;
// https에서만 쿠키 전송. 로컬 개발(http)에서만 해제
const SECURE = process.env.NODE_ENV === "production";

export type CurrentUser = { id: string; name: string; mustChangePin: boolean };

export async function pepper(): Promise<string> {
  const env = await getEnv();
  if (!env.PIN_PEPPER) throw new Error("PIN_PEPPER 비밀 값이 없습니다 (로컬은 .dev.vars, 배포는 provision이 등록)");
  return env.PIN_PEPPER;
}

async function sessionId(token: string) {
  return hashSecret(token, await pepper());
}

/** 서버 액션·라우트 핸들러에서만 호출 */
export async function startSession(userId: string): Promise<void> {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * DAY);
  const db = await getDb();
  await db.insert(sessions).values({
    id: await sessionId(token),
    userId,
    expiresAt: expires.toISOString(),
    userAgent: (await headers()).get("user-agent")?.slice(0, 300) ?? null,
  });
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: SECURE, sameSite: "lax", path: "/", expires });
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const sid = await sessionId(token);
  const row = await db
    .select({ session: sessions, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, sid), isNull(sessions.revokedAt)))
    .get();
  if (!row || !row.user.active) return null;
  const now = Date.now();
  const lastSeen = Date.parse(row.session.lastSeenAt);
  if (Date.parse(row.session.expiresAt) <= now || lastSeen + IDLE_DAYS * DAY <= now) return null;
  if (now - lastSeen > TOUCH_INTERVAL_MS) {
    await db.update(sessions).set({ lastSeenAt: new Date(now).toISOString() }).where(eq(sessions.id, sid));
  }
  return { id: row.user.id, name: row.user.name, mustChangePin: row.user.mustChangePin };
}

/** 한 요청 안에서 여러 번 불러도 DB는 한 번만 조회 */
export const getCurrentUserCached = cache(getCurrentUser);

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.update(sessions).set({ revokedAt: new Date().toISOString() }).where(eq(sessions.id, await sessionId(token)));
  }
  jar.delete(SESSION_COOKIE);
  jar.delete("church_edit"); // 로그아웃하면 편집 보기도 끈다
}

/** 이 사용자의 다른 모든 세션을 폐기(PIN 변경 시) */
export async function revokeOtherSessions(userId: string): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const keep = token ? await sessionId(token) : "";
  const db = await getDb();
  const rows = await db.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  const now = new Date().toISOString();
  for (const r of rows) if (r.id !== keep) await db.update(sessions).set({ revokedAt: now }).where(eq(sessions.id, r.id));
}
