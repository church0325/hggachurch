import { church } from "../../../src/church";
import { getDb, getEnv, getMedia } from "../../../src/db/client";
import { C } from "../../../src/db/schema";

export const dynamic = "force-dynamic";

/** 배포 확인용. 비밀값은 값이 아니라 등록 여부만 알린다 */
export async function GET() {
  const env = await getEnv();
  const out: Record<string, unknown> = { ok: true, church: church.id };
  try { out.firestore = (await (await getDb()).get(C.users, "admin-1")) ? "ok" : "no-admin"; } catch { out.firestore = "fail"; out.ok = false; }
  try {
    const m = await getMedia(), key = "_health/ping";
    await m.put(key, new TextEncoder().encode("ok"), "text/plain");
    out.storage = (await m.head(key)) ? "ok" : "fail";
    await m.delete([key]);
  } catch { out.storage = "fail"; out.ok = false; }
  out.secrets = { session: !!env.SESSION_SECRET, pepper: !!env.PIN_PEPPER };
  return Response.json(out, { status: out.ok ? 200 : 503 });
}
