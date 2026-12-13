import { getDb, getEnv } from "../../../src/db/client";
import { getPublicFile } from "../../../src/content/forms";
import type { Db } from "../../../src/content/store";
import { DOC_TYPES, contentDisposition, isFormExt } from "../../../src/lib/forms";

export const dynamic = "force-dynamic";

/** 서식 파일 내려받기. 게시된 서식의 파일만(임시저장·삭제된 서식은 404). hwp·hwpx 는 항상 내려받기, PDF 만 ?view=1 이면 브라우저에서 바로 연다 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) return new Response("Not found", { status: 404 });
  const f = await getPublicFile((await getDb()) as unknown as Db, id);
  if (!f || !isFormExt(f.ext) || !/^files\/[A-Za-z0-9]{32}\.(hwp|hwpx|pdf)$/.test(f.key)) return new Response("Not found", { status: 404 });
  const obj = await (await getEnv()).MEDIA.get(f.key);
  if (!obj) return new Response("Not found", { status: 404 });
  const inline = f.ext === "pdf" && new URL(req.url).searchParams.get("view") === "1";
  return new Response(obj.body, {
    headers: {
      "content-type": DOC_TYPES[f.ext],
      "content-length": String(obj.size),
      "content-disposition": contentDisposition(f.name, inline),
      "cache-control": "public, max-age=3600",
      "x-content-type-options": "nosniff",
    },
  });
}
