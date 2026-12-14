import { cookies, headers } from "next/headers";
import { cache } from "react";
import { getDb, getEnv } from "../../db/client";
import { C } from "../../db/schema";
import { stamp } from "../../server/clock";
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
  if (!env.PIN_PEPPER) throw new Error("PIN_PEPPER 비밀 값이 없습니다 (로컬은 .env.local, 배포는 Secret Manager)");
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
  const at = stamp();
  // expireAt(시각 형식)은 Firestore TTL 정책이 만료된 세션 문서를 자동으로 지우는 데 쓴다
  await db.set(C.sessions, await sessionId(token), {
    userId, createdAt: at, lastSeenAt: at, expiresAt: expires.toISOString(), expireAt: expires, revokedAt: null,
    userAgent: (await headers()).get("user-agent")?.slice(0, 300) ?? null,
  });
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, secure: SECURE, sameSite: "lax", path: "/", expires });
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const sid = await sessionId(token);
  const session = await db.get(C.sessions, sid);
  if (!session || session.revokedAt) return null;
  const user = await db.get(C.users, session.userId);
  if (!user || user.active === false) return null;
  const now = Date.now();
  const lastSeen = Date.parse(session.lastSeenAt);
  if (Date.parse(session.expiresAt) <= now || lastSeen + IDLE_DAYS * DAY <= now) return null;
  if (now - lastSeen > TOUCH_INTERVAL_MS) {
    await db.merge(C.sessions, sid, { lastSeenAt: new Date(now).toISOString() });
  }
  return { id: user.id, name: user.name, mustChangePin: user.mustChangePin !== false };
}

/** 한 요청 안에서 여러 번 불러도 DB는 한 번만 조회 */
export const getCurrentUserCached = cache(getCurrentUser);

export async function endSession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.merge(C.sessions, await sessionId(token), { revokedAt: new Date().toISOString() });
  }
  jar.delete(SESSION_COOKIE);
  jar.delete("church_edit"); // 로그아웃하면 편집 보기도 끈다
}

/** 이 사용자의 다른 모든 세션을 폐기(PIN 변경 시) */
export async function revokeOtherSessions(userId: string): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const keep = token ? await sessionId(token) : "";
  const db = await getDb();
  const rows = await db.list(C.sessions, { where: [["userId", "==", userId]] });
  const now = new Date().toISOString();
  for (const r of rows) if (r.id !== keep && !r.revokedAt) await db.merge(C.sessions, r.id, { revokedAt: now });
}
