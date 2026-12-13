import { getDb, getEnv } from "../../../../src/db/client";
import { sha256Hex } from "../../../../src/content/image";
import { addFileRow } from "../../../../src/content/forms";
import type { Db } from "../../../../src/content/store";
import { getCurrentUser } from "../../../../src/lib/auth/session";
import { DOC_TYPES, MAX_DOC, docKey, sniffDoc } from "../../../../src/lib/forms";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** 관리자가 올리는 서식 파일 한 개(hwp·pdf·hwpx). 확장자가 아니라 내용(앞부분 바이트)으로 형식을 확인하고, 내용이 같으면 같은 이름으로 한 번만 저장한다 */
export async function POST(req: Request) {
  const u = await getCurrentUser();
  if (!u || u.mustChangePin) return json({ ok: false, message: "로그인이 필요합니다." }, 401);
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return json({ ok: false, message: "허용되지 않은 요청입니다." }, 403);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_DOC) return json({ ok: false, message: `파일이 너무 큽니다. ${MAX_DOC / 1024 / 1024}MB 이하로 올려 주세요.` }, 413);
  const bytes = await req.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_DOC) return json({ ok: false, message: `파일이 너무 큽니다. ${MAX_DOC / 1024 / 1024}MB 이하로 올려 주세요.` }, 413);
  const ext = sniffDoc(new Uint8Array(bytes));
  if (!ext) return json({ ok: false, message: "한글(hwp, hwpx) 또는 PDF 파일만 올릴 수 있습니다." }, 415);
  const name = (new URL(req.url).searchParams.get("name") ?? "").normalize("NFC").replace(/[\\/\r\n]/g, "_").slice(0, 150) || `서식.${ext}`;
  const key = docKey(await sha256Hex(bytes), ext);
  const env = await getEnv();
  if (!(await env.MEDIA.head(key))) await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: DOC_TYPES[ext] } });
  const fileId = await addFileRow((await getDb()) as unknown as Db, { ext, name, storageKey: key, bytes: bytes.byteLength, sha256: key.slice("files/".length, "files/".length + 32) });
  return json({ ok: true, fileId, ext, name, bytes: bytes.byteLength });
}
