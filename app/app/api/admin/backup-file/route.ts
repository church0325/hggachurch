import { getEnv } from "../../../../src/db/client";
import { getCurrentUser } from "../../../../src/lib/auth/session";

export const dynamic = "force-dynamic";

/** 백업용: 공개 주소가 없는 서식 파일(files/…)을 관리자에게만 내준다 */
export async function GET(req: Request) {
  const u = await getCurrentUser();
  if (!u || u.mustChangePin) return new Response("Unauthorized", { status: 401 });
  const key = new URL(req.url).searchParams.get("key") ?? "";
  if (!/^files\/[A-Za-z0-9]{32}\.(hwp|hwpx|pdf)$/.test(key)) return new Response("Not found", { status: 404 });
  const obj = await (await getEnv()).MEDIA.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(obj.body, { headers: { "content-type": "application/octet-stream", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}
