import { asc, count, desc, eq, gt } from "drizzle-orm";
import { pushLog, pushSubscriptions } from "../db/schema";
import type { Db } from "../content/store";
import { isPushEndpoint, sendPush } from "./webpush";

export const MAX_SUBSCRIPTIONS = 5000;
export const CHUNK = 25; // 한 번 요청에서 보내는 수(무료 플랜의 요청당 외부 요청 한도 50 아래)
const B64U = /^[A-Za-z0-9_-]+$/;

export type SubInput = { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };

/** 구독 저장(같은 기기는 갱신). 형식·푸시 서비스 주소·총 개수를 검사한다 */
export async function saveSubscription(db: Db, raw: SubInput): Promise<{ ok: true } | { ok: false; message: string }> {
  const { endpoint } = raw; const p256dh = raw.keys?.p256dh, auth = raw.keys?.auth;
  if (!isPushEndpoint(endpoint)) return { ok: false, message: "알림을 받을 수 없는 기기입니다." };
  if (typeof p256dh !== "string" || typeof auth !== "string" || p256dh.length !== 87 || auth.length !== 22 || !B64U.test(p256dh) || !B64U.test(auth)) return { ok: false, message: "구독 정보가 올바르지 않습니다." };
  const exists = await db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint)).get();
  if (exists) { await db.update(pushSubscriptions).set({ p256dh, auth }).where(eq(pushSubscriptions.id, exists.id)); return { ok: true }; }
  const n = (await db.select({ n: count() }).from(pushSubscriptions).get())?.n ?? 0;
  if (n >= MAX_SUBSCRIPTIONS) return { ok: false, message: "알림 신청이 가득 찼습니다. 교회에 문의해 주세요." };
  await db.insert(pushSubscriptions).values({ endpoint, p256dh, auth });
  return { ok: true };
}

export async function removeSubscription(db: Db, endpoint: unknown) {
  if (typeof endpoint !== "string") return;
  await db.delete(pushSubscriptions).where(eq(pushSubscriptions.endpoint, endpoint));
}

export type Message = { title: string; body: string; url?: string };

/** 보낼 내용 검증: 제목 40자, 내용 120자, 이동 주소는 사이트 안 경로(/로 시작, //·공백 불가)만 */
export function validateMessage(raw: unknown): { ok: true; value: Message } | { ok: false; errors: Record<string, string> } {
  const r = (raw ?? {}) as Record<string, unknown>; const errors: Record<string, string> = {};
  const t = (v: unknown) => (typeof v === "string" ? v.normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ").trim() : "");
  const title = t(r.title), body = t(r.body), url = t(r.url);
  if (!title) errors.title = "제목을 입력해 주세요."; else if ([...title].length > 40) errors.title = "제목은 40자까지 쓸 수 있습니다.";
  if (!body) errors.body = "내용을 입력해 주세요."; else if ([...body].length > 120) errors.body = "내용은 120자까지 쓸 수 있습니다.";
  if (url && !/^\/(?!\/)[^\s]*$/.test(url)) errors.url = "이동 주소는 /news 처럼 /로 시작하는 사이트 안 주소만 쓸 수 있습니다.";
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: { title, body, ...(url ? { url } : {}) } };
}

export async function startSend(db: Db, msg: Message, userId: string) {
  const total = (await db.select({ n: count() }).from(pushSubscriptions).get())?.n ?? 0;
  const id = crypto.randomUUID();
  await db.insert(pushLog).values({ id, title: msg.title, body: msg.body, url: msg.url ?? null, total, createdBy: userId, done: total === 0 });
  return { id, total };
}

/** 구독자를 id 순으로 CHUNK명씩 보낸다. 만료(404/410)된 구독은 지운다. 같은 알림을 두 번 보내지 않도록 cursor를 로그에 남긴다 */
export async function sendChunk(db: Db, logId: string, vapid: { subject: string; publicKey: string; privateKey: string }, fetchImpl: typeof fetch = fetch) {
  const log = await db.select().from(pushLog).where(eq(pushLog.id, logId)).get();
  if (!log) return null;
  if (log.done) return log;
  const subs = await db.select().from(pushSubscriptions).where(log.cursor ? gt(pushSubscriptions.id, log.cursor) : undefined).orderBy(asc(pushSubscriptions.id)).limit(CHUNK);
  let sent = 0, failed = 0, removed = 0;
  const msg: Message = { title: log.title, body: log.body, ...(log.url ? { url: log.url } : {}) };
  await Promise.all(subs.map(async (s) => {
    try {
      const r = await sendPush(s, msg, vapid, fetchImpl);
      if (r.gone) { removed++; await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id)); }
      else if (r.status >= 200 && r.status < 300) sent++; else failed++;
    } catch { failed++; }
  }));
  const done = subs.length < CHUNK;
  await db.update(pushLog).set({ sent: log.sent + sent, failed: log.failed + failed, removed: log.removed + removed, cursor: subs.length ? subs[subs.length - 1].id : log.cursor, done }).where(eq(pushLog.id, logId));
  return (await db.select().from(pushLog).where(eq(pushLog.id, logId)).get()) ?? null;
}

export const recentLogs = (db: Db, n = 10) => db.select().from(pushLog).orderBy(desc(pushLog.createdAt)).limit(n);
export const subscriberCount = async (db: Db) => (await db.select({ n: count() }).from(pushSubscriptions).get())?.n ?? 0;
