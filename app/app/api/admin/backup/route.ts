import { church } from "../../../../src/church";
import { getEnv } from "../../../../src/db/client";
import { collectBackup, type Row } from "../../../../src/lib/backup";
import { getCurrentUser } from "../../../../src/lib/auth/session";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** 백업에 담을 DB 내용과 연도별 사진 목록(docs/13 §4.4). 사진 자체는 브라우저가 /media/ 에서 받는다 */
export async function GET() {
  const u = await getCurrentUser();
  if (!u || u.mustChangePin) return json({ ok: false, message: "로그인이 필요합니다." }, 401);
  const env = await getEnv();
  const out = await collectBackup(async (sql) => (await env.DB.prepare(sql).all<Row>()).results, async (key) => !!(await env.MEDIA.head(key)));
  return json({ ok: true, church: church.id, ...out });
}
