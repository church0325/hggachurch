/**
 * 게시판 글 관리(M4-5): 검증·저장·삭제·목록. 글 한 건이 저장 단위이고, 상태는 임시저장(draft)/게시(published).
 * 삭제는 지우지 않고 숨긴다(deleted_at). 사진은 올릴 때 media 행이 생기고, 저장할 때 글에 연결된다.
 */
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { media, postMedia, posts } from "../db/schema";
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

/** 새 글(id 없음) 또는 수정. status로 임시저장/게시를 정한다. 사진은 올려 둔 media 행에서 찾는다 */
export async function savePost(db: Db, board: string, raw: unknown, status: "draft" | "published", userId: string, id?: string, expectedVersion?: number): Promise<SaveResult> {
  const v = validatePost(board, raw);
  if (!v.ok) return v;
  const input = v.value;
  const imgs = input.images ?? [];
  const rows = imgs.length ? await db.select({ id: media.id, key: media.storageKey }).from(media).where(inArray(media.storageKey, imgs.map((i) => keyOfPath(i.path)))) : [];
  const byKey = new Map(rows.map((r) => [r.key, r.id]));
  const missing = imgs.findIndex((i) => !byKey.has(keyOfPath(i.path)));
  if (missing >= 0) return { ok: false, message: "입력 내용을 확인해 주세요.", errors: { [`images.${missing}.path`]: "올리지 않은 사진입니다. 다시 올려 주세요." } };
  const mediaIds = imgs.map((i) => byKey.get(keyOfPath(i.path))!);
  const stamp = new Date().toISOString();
  const common = { title: input.title, date: input.date, summary: input.summary ?? null, body: input.body ?? null, coverMediaId: mediaIds[0] ?? null, status, updatedAt: stamp };
  let postId = id;
  const stmts: unknown[] = [];
  if (id) {
    const cur = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.board, board), isNull(posts.deletedAt))).get();
    if (!cur) return { ok: false, message: "글을 찾을 수 없습니다. 이미 삭제되었을 수 있습니다." };
    if (expectedVersion !== undefined && cur.version !== expectedVersion) return { ok: false, message: "다른 화면에서 이 글이 바뀌었습니다. 새로고침한 뒤 다시 고쳐 주세요.", conflict: true };
    stmts.push(db.update(posts).set({ ...common, version: cur.version + 1, publishedAt: status === "published" ? cur.publishedAt ?? stamp : cur.publishedAt }).where(eq(posts.id, id)));
    stmts.push(db.delete(postMedia).where(eq(postMedia.postId, id)));
  } else {
    postId = crypto.randomUUID();
    stmts.push(db.insert(posts).values({ id: postId, board, ...common, authorId: userId, publishedAt: status === "published" ? stamp : null }));
  }
  imgs.forEach((i, k) => {
    stmts.push(db.insert(postMedia).values({ postId: postId!, mediaId: mediaIds[k], sort: k }));
    stmts.push(db.update(media).set({ alt: i.alt || null }).where(eq(media.id, mediaIds[k])));
  });
  await db.batch(stmts);
  return { ok: true, id: postId!, status };
}

export async function deletePost(db: Db, board: string, id: string): Promise<boolean> {
  const cur = await db.select({ id: posts.id }).from(posts).where(and(eq(posts.id, id), eq(posts.board, board), isNull(posts.deletedAt))).get();
  if (!cur) return false;
  await db.update(posts).set({ deletedAt: new Date().toISOString(), status: "hidden" }).where(eq(posts.id, id));
  return true;
}

/** 게시된 글을 방문자에게 안 보이게 내린다(임시저장으로 되돌림, 글·사진은 그대로). 게시된 글이 없으면 false */
export async function unpublishPost(db: Db, board: string, id: string): Promise<boolean> {
  const cur = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.board, board), isNull(posts.deletedAt))).get();
  if (!cur) return false;
  await db.update(posts).set({ status: "draft", version: cur.version + 1, updatedAt: new Date().toISOString() }).where(eq(posts.id, id));
  return true;
}

/** 관리 목록: 임시저장 포함, 삭제한 글 제외 */
export async function listAdminPosts(db: Db, board: string) {
  return db.select({ id: posts.id, title: posts.title, date: posts.date, status: posts.status }).from(posts)
    .where(and(eq(posts.board, board), isNull(posts.deletedAt))).orderBy(desc(posts.date), desc(posts.createdAt)).limit(300);
}

export async function getAdminPost(db: Db, board: string, id: string) {
  const post = await db.select().from(posts).where(and(eq(posts.id, id), eq(posts.board, board), isNull(posts.deletedAt))).get();
  if (!post) return null;
  const images = await db.select({ key: media.storageKey, alt: media.alt }).from(postMedia).innerJoin(media, eq(media.id, postMedia.mediaId)).where(eq(postMedia.postId, id)).orderBy(asc(postMedia.sort));
  return { post, images: images.map((i) => ({ path: `/media/${i.key}`, alt: i.alt ?? "" })) };
}

/** 올리고 글에 붙이지 않은 사진 정리(24시간 지난 것만). 지운 개수를 돌려준다 */
export async function sweepPostMedia(db: Db, bucket: R2Bucket, now = Date.now(), minAgeMs = 24 * 60 * 60 * 1000): Promise<number> {
  const rows = await db.select({ id: media.id, key: media.storageKey, thumb: media.thumbKey, at: media.createdAt }).from(media).leftJoin(postMedia, eq(postMedia.mediaId, media.id)).where(isNull(postMedia.postId));
  const old = rows.filter((r) => r.key.startsWith("posts/") && now - new Date(r.at).getTime() > minAgeMs);
  if (!old.length) return 0;
  const keys = old.flatMap((r) => (r.thumb ? [r.key, r.thumb] : [r.key]));
  for (let i = 0; i < keys.length; i += 100) await bucket.delete(keys.slice(i, i + 100));
  await db.delete(media).where(inArray(media.id, old.map((r) => r.id)));
  return old.length;
}

/** 말씀나눔에서 이미 쓴 절기들(입력 칸 목록용). 기본 절기 목록 + 직접 입력해 저장한 절기 */
export async function listSermonSeasons(db: Db): Promise<string[]> {
  const rows = await db.select({ body: posts.body }).from(posts).where(and(eq(posts.board, SERMON_BOARD), isNull(posts.deletedAt))).limit(500);
  return seasonOptions(rows.flatMap((r) => decodeSermon(r.body)?.season ?? []));
}
