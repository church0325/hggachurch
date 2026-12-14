/**
 * 게시판 글 관리(M4-5): 검증·저장·삭제·목록. 글 한 건이 저장 단위이고, 상태는 임시저장(draft)/게시(published).
 * 삭제는 지우지 않고 숨긴다(deletedAt). 사진은 올릴 때 media 문서가 생기고, 저장할 때 글 문서 안에 사진 목록으로 담긴다(조인 없음).
 */
import { C, type PostDoc, type PostImage } from "../db/schema";
import { docId, newId, stamp } from "../server/clock";
import type { MediaStore } from "../server/store";
import type { ContentDef, FieldDef } from "./types";
import { validateContent } from "./validate";
import type { Db } from "./store";
import { decodeSermon, encodeSermon, seasonOptions, SERMON_BOARD, validateSermon } from "../lib/sermon";

export const BOARD_TITLES: Record<string, string> = { bulletin: "주보", news: "교회소식", gallery: "갤러리", mission: "선교 소식", notice: "공지", story: "선교이야기", sermon: "말씀나눔" };
export const MAX_IMAGES: Record<string, number> = { gallery: 60, story: 60, bulletin: 8, sermon: 0 };
const DEFAULT_MAX_IMAGES = 20;

const IMG_PATH = { re: "^/media/posts/[A-Za-z0-9._-]{1,200}$", message: "올린 사진만 쓸 수 있습니다." };

export function postFields(board: string): FieldDef[] {
  const alt = board !== "bulletin"; // 주보는 쪽 번호가 설명 역할
  return [
    { name: "title", label: "제목", type: "text", max: 80, required: true },
    { name: "date", label: "날짜", type: "text", max: 10, required: true, pattern: { re: "^[0-9]{4}-[0-9]{2}-[0-9]{2}$", message: "날짜를 2026-12-06 처럼 적어 주세요." } },
    { name: "summary", label: "한 줄 소개(목록에 보임)", type: "text", max: 120 },
    { name: "body", label: "내용", type: "richtext", max: 8000 },
    {
      name: "images", label: "사진", type: "rows", max: MAX_IMAGES[board] ?? DEFAULT_MAX_IMAGES,
      of: [
        { name: "path", label: "사진", type: "text", max: 220, required: true, pattern: IMG_PATH },
        { name: "alt", label: "사진 설명", type: "text", max: 150, required: alt },
      ],
    },
  ];
}

const defFor = (board: string): ContentDef => ({ key: `post:${board}`, label: BOARD_TITLES[board] ?? board, pagePath: `/${board}`, storage: { kind: "setting", key: `post:${board}` }, fields: postFields(board) });

export type PostInput = { title: string; date: string; summary?: string; body?: string; images?: { path: string; alt?: string }[] };
export type PostFail = { ok: false; message: string; errors?: Record<string, string> };

const validDate = (s: string) => { const d = new Date(`${s}T00:00:00Z`); return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s); };

export function validatePost(board: string, raw: unknown): { ok: true; value: PostInput } | PostFail {
  const r = validateContent(defFor(board), raw);
  if (!r.ok) return { ok: false, message: "입력 내용을 확인해 주세요.", errors: r.errors };
  const v = r.value as Record<string, unknown>;
  if (typeof v.date !== "string" || !validDate(v.date)) return { ok: false, message: "입력 내용을 확인해 주세요.", errors: { date: "없는 날짜입니다." } };
  if (board === SERMON_BOARD) {
    // 말씀나눔: 본문 칸에 유튜브 주소·본문·설교자·예배 구분이 JSON 으로 들어 있다. 사진은 없다
    const m = decodeSermon(typeof v.body === "string" ? v.body : "");
    if (!m) return { ok: false, message: "입력 내용을 확인해 주세요.", errors: { youtube: "유튜브 주소를 넣어 주세요." } };
    const sv = validateSermon(m, null);
    if (!sv.ok) return { ok: false, message: "입력 내용을 확인해 주세요.", errors: sv.errors };
    return { ok: true, value: { title: v.title as string, date: v.date as string, body: encodeSermon(sv.value) } };
  }
  const paths = ((v.images as { path: string }[] | undefined) ?? []).map((i) => i.path);
  if (new Set(paths).size !== paths.length) return { ok: false, message: "입력 내용을 확인해 주세요.", errors: { images: "같은 사진이 두 번 들어 있습니다." } };
  return { ok: true, value: v as unknown as PostInput };
}

export const keyOfPath = (p: string) => p.replace(/^\/media\//, "");

export type SaveResult = { ok: true; id: string; status: "draft" | "published" } | PostFail | { ok: false; message: string; conflict: true };

/** 연도 탭용 집계(boardMeta)를 게시된 글에서 다시 만든다. 글을 쓰거나 지우는 쪽이 부른다(방문자 화면은 이 문서 하나만 읽는다) */
export async function rebuildBoardMeta(db: Db, board: string): Promise<void> {
  const rows = await db.list(C.posts, { where: [["board", "==", board], ["status", "==", "published"]] });
  const years: Record<string, number> = {};
  const services: Record<string, Record<string, number>> = {};
  for (const r of rows) {
    const y = String(r.date).slice(0, 4);
    if (!/^\d{4}$/.test(y)) continue;
    years[y] = (years[y] ?? 0) + 1;
    if (r.service) { const sv = (services[r.service] ??= {}); sv[y] = (sv[y] ?? 0) + 1; }
  }
  await db.set(C.boardMeta, board, { years, services });
}

/** 글에 붙은 사진 수(refs)를 더하거나 뺀다. 올리고 아무 글에도 붙지 않은 사진을 정리할 때 쓴다 */
async function bumpRefs(db: Db, keys: string[], by: 1 | -1) {
  for (const key of keys) await db.tx(async (t) => {
    const m = await t.get(C.media, docId(key));
    if (m) t.set(C.media, m.id, { ...m, refs: Math.max(0, (m.refs ?? 0) + by) });
  });
}

/** 새 글(id 없음) 또는 수정. status로 임시저장/게시를 정한다. 사진은 올려 둔 media 문서에서 찾는다 */
export async function savePost(db: Db, board: string, raw: unknown, status: "draft" | "published", userId: string, id?: string, expectedVersion?: number): Promise<SaveResult> {
  const v = validatePost(board, raw);
  if (!v.ok) return v;
  const input = v.value;
  const imgs = input.images ?? [];
  const keys = imgs.map((i) => keyOfPath(i.path));
  const docs = await db.getMany(C.media, keys.map(docId));
  const missing = docs.findIndex((d) => !d);
  if (missing >= 0) return { ok: false, message: "입력 내용을 확인해 주세요.", errors: { [`images.${missing}.path`]: "올리지 않은 사진입니다. 다시 올려 주세요." } };
  const images: PostImage[] = imgs.map((i, k) => ({ key: keys[k], thumbKey: docs[k]!.thumbKey ?? null, alt: i.alt || null, width: docs[k]!.width ?? null, height: docs[k]!.height ?? null }));
  const stampNow = stamp();
  const common = {
    title: input.title, date: input.date, summary: input.summary ?? null, body: input.body ?? null, status, updatedAt: stampNow,
    images, photoCount: images.length, cover: images[0] ? { key: images[0].key, thumbKey: images[0].thumbKey } : null,
    service: board === SERMON_BOARD ? decodeSermon(input.body ?? "")?.service ?? null : null,
  };
  const postId = id ?? newId();
  const result = await db.tx<SaveResult & { before?: string[] }>(async (t) => {
    if (!id) {
      t.set(C.posts, postId, { board, ...common, authorId: userId, publishedAt: status === "published" ? stampNow : null, deletedAt: null, version: 1, createdAt: stampNow });
      return { ok: true, id: postId, status, before: [] };
    }
    const cur = await t.get(C.posts, id);
    if (!cur || cur.board !== board || cur.deletedAt) return { ok: false, message: "글을 찾을 수 없습니다. 이미 삭제되었을 수 있습니다." };
    if (expectedVersion !== undefined && cur.version !== expectedVersion) return { ok: false, message: "다른 화면에서 이 글이 바뀌었습니다. 새로고침한 뒤 다시 고쳐 주세요.", conflict: true };
    const { id: _id, ...rest } = cur;
    t.set(C.posts, id, { ...rest, ...common, version: cur.version + 1, publishedAt: status === "published" ? cur.publishedAt ?? stampNow : cur.publishedAt });
    return { ok: true, id, status, before: ((cur.images ?? []) as PostImage[]).map((i) => i.key) };
  });
  if (!result.ok) return result;
  const before = new Set(result.before ?? []), after = new Set(keys);
  await bumpRefs(db, [...after].filter((k) => !before.has(k)), 1);
  await bumpRefs(db, [...before].filter((k) => !after.has(k)), -1);
  await rebuildBoardMeta(db, board);
  return { ok: true, id: postId, status };
}

export async function deletePost(db: Db, board: string, id: string): Promise<boolean> {
  const ok = await db.tx(async (t) => {
    const cur = await t.get(C.posts, id);
    if (!cur || cur.board !== board || cur.deletedAt) return false;
    const { id: _id, ...rest } = cur;
    t.set(C.posts, id, { ...rest, deletedAt: stamp(), status: "hidden" });
    return true;
  });
  if (ok) await rebuildBoardMeta(db, board);
  return ok;
}

/** 게시된 글을 방문자에게 안 보이게 내린다(임시저장으로 되돌림, 글·사진은 그대로). 게시된 글이 없으면 false */
export async function unpublishPost(db: Db, board: string, id: string): Promise<boolean> {
  const ok = await db.tx(async (t) => {
    const cur = await t.get(C.posts, id);
    if (!cur || cur.board !== board || cur.deletedAt) return false;
    const { id: _id, ...rest } = cur;
    t.set(C.posts, id, { ...rest, status: "draft", version: cur.version + 1, updatedAt: stamp() });
    return true;
  });
  if (ok) await rebuildBoardMeta(db, board);
  return ok;
}

/** 관리 목록: 임시저장 포함, 삭제한 글 제외 */
export async function listAdminPosts(db: Db, board: string) {
  const rows = await db.list(C.posts, { where: [["board", "==", board]], order: [["date", "desc"], ["createdAt", "desc"]], limit: 500 });
  return rows.filter((r) => !r.deletedAt).slice(0, 300).map((r) => ({ id: r.id, title: r.title as string, date: r.date as string, status: r.status as PostDoc["status"] }));
}

export async function getAdminPost(db: Db, board: string, id: string) {
  const post = await db.get(C.posts, id);
  if (!post || post.board !== board || post.deletedAt) return null;
  return { post: post as unknown as PostDoc, images: ((post.images ?? []) as PostImage[]).map((i) => ({ path: `/media/${i.key}`, alt: i.alt ?? "" })) };
}

/** 올리고 글에 붙이지 않은 사진 정리(24시간 지난 것만). 지운 개수를 돌려준다 */
export async function sweepPostMedia(db: Db, bucket: MediaStore, now = Date.now(), minAgeMs = 24 * 60 * 60 * 1000): Promise<number> {
  const rows = await db.list(C.media, { where: [["refs", "<=", 0]] });
  const old = rows.filter((r) => String(r.storageKey).startsWith("posts/") && now - new Date(r.createdAt).getTime() > minAgeMs);
  if (!old.length) return 0;
  await bucket.delete(old.flatMap((r) => (r.thumbKey ? [r.storageKey, r.thumbKey] : [r.storageKey])));
  await db.batch(old.map((r) => ({ op: "delete" as const, col: C.media, id: r.id })));
  return old.length;
}

/** 말씀나눔에서 이미 쓴 절기들(입력 칸 목록용). 기본 절기 목록 + 직접 입력해 저장한 절기 */
export async function listSermonSeasons(db: Db): Promise<string[]> {
  const rows = await db.list(C.posts, { where: [["board", "==", SERMON_BOARD]], limit: 500 });
  return seasonOptions(rows.filter((r) => !r.deletedAt).flatMap((r) => decodeSermon(r.body)?.season ?? []));
}
