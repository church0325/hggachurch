import { getEnv } from "../../../src/db/client";

export const dynamic = "force-dynamic";

// R2의 사진을 내보낸다(R2 커스텀 도메인을 연결하기 전까지 쓰는 경로, docs/04 S7). 열 수 있는 경로는 posts/·site/ 아래만.
const KEY = /^(posts|site)\/[A-Za-z0-9._\/-]{1,200}$/;
const TYPES: Record<string, string> = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", mp4: "video/mp4" };

export async function GET(req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  if (!KEY.test(key) || key.includes("..")) return new Response("Not found", { status: 404 });
  const env = await getEnv();
  // 영상은 앞뒤로 건너뛰며 재생하려고 구간 요청(Range)에 답한다(사파리는 이게 없으면 재생 안 됨)
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && key.endsWith(".mp4")) {
    const head = await env.MEDIA.head(key);
    if (!head) return new Response("Not found", { status: 404 });
    const size = head.size;
    let start = range[1] === "" ? Math.max(0, size - Number(range[2])) : Number(range[1]);
    let end = range[1] === "" || range[2] === "" ? size - 1 : Math.min(Number(range[2]), size - 1);
    if (!(start <= end) || start >= size) return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    const part = await env.MEDIA.get(key, { range: { offset: start, length: end - start + 1 } });
    if (!part) return new Response("Not found", { status: 404 });
    return new Response(part.body, { status: 206, headers: { "content-type": "video/mp4", "content-range": `bytes ${start}-${end}/${size}`, "content-length": String(end - start + 1), "accept-ranges": "bytes", "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" } });
  }
  const obj = await env.MEDIA.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  const etag = obj.httpEtag;
  const headers = new Headers({
    "accept-ranges": "bytes",
    "content-type": obj.httpMetadata?.contentType ?? TYPES[key.split(".").pop() ?? ""] ?? "application/octet-stream",
    "cache-control": "public, max-age=86400",
    etag,
    "x-content-type-options": "nosniff",
  });
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(obj.body, { headers });
}
