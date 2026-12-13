import { church } from "../../../src/church";
import { getDb, getEnv } from "../../../src/db/client";
import { users } from "../../../src/db/schema";
import { count } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** 배포 확인용. 비밀값은 값이 아니라 등록 여부만 알린다 */
export async function GET() {
  const env = await getEnv();
  const out: Record<string, unknown> = { ok: true, church: church.id };
  try { out.d1 = (await (await getDb()).select({ n: count() }).from(users).get()) ? "ok" : "fail"; } catch (e) { out.d1 = "fail"; out.ok = false; }
  try {
    const key = "_health/ping";
    await env.MEDIA.put(key, "ok"); out.r2 = (await (await env.MEDIA.get(key))?.text()) === "ok" ? "ok" : "fail"; await env.MEDIA.delete(key);
  } catch { out.r2 = "fail"; out.ok = false; }
  out.secrets = { session: !!env.SESSION_SECRET, pepper: !!env.PIN_PEPPER };
  return Response.json(out, { status: out.ok ? 200 : 503 });
}
