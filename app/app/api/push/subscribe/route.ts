import { featureOn } from "../../../../src/church";
import { getDb } from "../../../../src/db/client";
import type { Db } from "../../../../src/content/store";
import { removeSubscription, saveSubscription } from "../../../../src/lib/push-store";

export const dynamic = "force-dynamic";
const json = (b: unknown, status = 200) => Response.json(b, { status, headers: { "cache-control": "no-store" } });

/** 방문자의 알림 신청/해지(익명). 같은 사이트에서 온 요청만, 본문은 작게 */
async function guard(req: Request) {
  if (!featureOn("push")) return json({ ok: false, message: "알림 기능이 꺼져 있습니다." }, 404);
  const origin = req.headers.get("origin");
  if (!origin || new URL(origin).host !== req.headers.get("host")) return json({ ok: false, message: "허용되지 않은 요청입니다." }, 403);
  if (Number(req.headers.get("content-length") ?? 0) > 4096) return json({ ok: false, message: "요청이 너무 큽니다." }, 413);
  return null;
}

export async function POST(req: Request) {
  const blocked = await guard(req); if (blocked) return blocked;
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ ok: false, message: "요청 형식이 올바르지 않습니다." }, 400);
  const r = await saveSubscription((await getDb()) as unknown as Db, body);
  return json(r, r.ok ? 200 : 400);
}

export async function DELETE(req: Request) {
  const blocked = await guard(req); if (blocked) return blocked;
  const body = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  await removeSubscription((await getDb()) as unknown as Db, body?.endpoint);
  return json({ ok: true });
}
