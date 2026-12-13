"use server";
import { featureOn } from "../../../src/church";
import { getDb, getEnv } from "../../../src/db/client";
import { auditLog, type pushLog } from "../../../src/db/schema";
import type { Db } from "../../../src/content/store";
import { getCurrentUser } from "../../../src/lib/auth/session";
import { getOrigin } from "../../../src/lib/origin";
import { sendChunk, startSend, validateMessage } from "../../../src/lib/push-store";

type Log = typeof pushLog.$inferSelect;
export type SendState = { ok: true; id: string; total: number; sent: number; failed: number; removed: number; done: boolean } | { ok: false; message: string; errors?: Record<string, string> };

async function admin() {
  const u = await getCurrentUser();
  return u && !u.mustChangePin ? u : null;
}
const view = (l: Log): SendState => ({ ok: true, id: l.id, total: l.total, sent: l.sent, failed: l.failed, removed: l.removed, done: l.done });

/** 1단계: 알림 기록을 만들고(구독자 수 확정) 첫 묶음을 보낸다 */
export async function startPushAction(raw: unknown): Promise<SendState> {
  const u = await admin();
  if (!u) return { ok: false, message: "로그인이 필요합니다." };
  if (!featureOn("push")) return { ok: false, message: "알림 기능이 꺼져 있습니다." };
  const v = validateMessage(raw);
  if (!v.ok) return { ok: false, message: "입력 내용을 확인해 주세요.", errors: v.errors };
  const db = (await getDb()) as unknown as Db;
  const { id } = await startSend(db, v.value, u.id);
  await (await getDb()).insert(auditLog).values({ userId: u.id, action: "push.send", target: id, detail: { title: v.value.title } });
  return continuePushAction(id);
}

/** 2단계 이후: 다음 묶음을 보낸다(화면이 끝날 때까지 반복해서 부른다) */
export async function continuePushAction(id: string): Promise<SendState> {
  const u = await admin();
  if (!u) return { ok: false, message: "로그인이 필요합니다." };
  const env = await getEnv();
  if (!env.VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return { ok: false, message: "알림 키가 아직 등록되지 않았습니다(배포 때 자동 등록됩니다)." };
  const log = await sendChunk((await getDb()) as unknown as Db, String(id), { subject: await getOrigin(), publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY });
  return log ? view(log) : { ok: false, message: "알림 기록을 찾을 수 없습니다." };
}
