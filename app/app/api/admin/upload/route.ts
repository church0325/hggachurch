import { getDb, getMedia } from "../../../../src/db/client";
import { C } from "../../../../src/db/schema";
import { docId, stamp } from "../../../../src/server/clock";
import { MAX_UPLOAD, MAX_VIDEO, sha256Hex, siteKey, sniffImage, sniffMp4 } from "../../../../src/content/image";
import { getCurrentUser } from "../../../../src/lib/auth/session";
import { ICON_SIZES, iconKey, pngSize } from "../../../../src/lib/icons";

export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** 관리자가 패널에서 올리는 사진 한 장. 내용(매직 바이트)을 직접 확인하고, 내용이 같으면 같은 이름으로 저장한다 */
export async function POST(req: Request) {
  const u = await getCurrentUser();
  if (!u || u.mustChangePin) return json({ ok: false, message: "로그인이 필요합니다." }, 401);
  // 같은 사이트에서 보낸 요청만(다른 사이트가 관리자 쿠키로 올리는 것을 막는다)
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== (req.headers.get("x-forwarded-host")?.split(",")[0].trim() ?? req.headers.get("host"))) return json({ ok: false, message: "허용되지 않은 요청입니다." }, 403);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (new URL(req.url).searchParams.get("kind") === "video") {
    // 대표 영상(MP4): 내용을 직접 확인하고, 내용이 같으면 같은 이름으로 저장
    if (len > MAX_VIDEO) return json({ ok: false, message: `영상이 너무 큽니다. ${MAX_VIDEO / 1024 / 1024}MB 이하로 줄여서 올려 주세요.` }, 413);
    const vb = await req.arrayBuffer();
    if (vb.byteLength === 0 || vb.byteLength > MAX_VIDEO) return json({ ok: false, message: `영상이 너무 큽니다. ${MAX_VIDEO / 1024 / 1024}MB 이하로 줄여서 올려 주세요.` }, 413);
    if (!sniffMp4(new Uint8Array(vb))) return json({ ok: false, message: "MP4 영상 파일만 올릴 수 있습니다." }, 415);
    const vkey = siteKey(await sha256Hex(vb), "mp4");
    const vstore = await getMedia();
    if (!(await vstore.head(vkey))) await vstore.put(vkey, new Uint8Array(vb), "video/mp4");
    return json({ ok: true, path: `/media/${vkey}` });
  }
  if (len > MAX_UPLOAD) return json({ ok: false, message: "사진이 너무 큽니다. 다른 사진으로 시도해 주세요." }, 413);
  const bytes = await req.arrayBuffer();
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_UPLOAD) return json({ ok: false, message: "사진이 너무 큽니다. 다른 사진으로 시도해 주세요." }, 413);
  const kind = sniffImage(new Uint8Array(bytes));
  if (!kind) return json({ ok: false, message: "사진 파일(JPG, PNG, WebP)만 올릴 수 있습니다." }, 415);
  const sha = await sha256Hex(bytes);
  const url = new URL(req.url);
  const mode = url.searchParams.get("kind"); // 없음: 고정 페이지 사진(site/), post: 게시판 사진, thumb: 게시판 사진의 작은 그림
  const store = await getMedia();
  if (mode === "icon") {
    // 로고에서 만든 아이콘: 이름은 서버가 로고 이름에서 정하고, 크기가 맞는 PNG만 받는다
    const size = Number(url.searchParams.get("size")), logo = url.searchParams.get("for") ?? "";
    const key = (ICON_SIZES as readonly number[]).includes(size) ? iconKey(logo, size) : null;
    const dim = pngSize(new Uint8Array(bytes));
    if (!key || dim?.w !== size || dim.h !== size || !(await store.head(logo.slice("/media/".length)))) return json({ ok: false, message: "허용되지 않은 요청입니다." }, 400);
    await store.put(key, new Uint8Array(bytes), "image/png");
    return json({ ok: true, path: `/media/${key}` });
  }
  if (mode === "post" || mode === "thumb") {
    const dim = (n: string) => { const v = Number(url.searchParams.get(n)); return Number.isInteger(v) && v > 0 && v < 20000 ? v : null; };
    const key = mode === "post" ? `posts/${sha.slice(0, 32)}.${kind.ext}` : `posts/t-${sha.slice(0, 32)}.${kind.ext}`;
    if (!(await store.head(key))) await store.put(key, new Uint8Array(bytes), kind.mime);
    const db = await getDb();
    if (mode === "post") {
      if (!(await db.get(C.media, docId(key)))) await db.set(C.media, docId(key), { storageKey: key, thumbKey: null, mime: kind.mime, width: dim("w"), height: dim("h"), bytes: bytes.byteLength, sha256: sha, alt: null, refs: 0, createdAt: stamp() });
    } else {
      const forPath = url.searchParams.get("for") ?? "";
      if (!/^\/media\/posts\/[A-Za-z0-9._-]{1,200}$/.test(forPath)) return json({ ok: false, message: "허용되지 않은 요청입니다." }, 400);
      const base = docId(forPath.replace("/media/", ""));
      if (await db.get(C.media, base)) await db.merge(C.media, base, { thumbKey: key });
    }
    return json({ ok: true, path: `/media/${key}` });
  }
  const key = siteKey(sha, kind.ext);
  if (!(await store.head(key))) await store.put(key, new Uint8Array(bytes), kind.mime);
  return json({ ok: true, path: `/media/${key}` });
}
