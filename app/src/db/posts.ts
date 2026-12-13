import { and, asc, count, desc, eq, isNull, like, sql } from "drizzle-orm";
import { getDb } from "./client";
import { media, postMedia, posts } from "./schema";
import { DEFAULT_PAGE_SIZE } from "../lib/board-view";
import { decodeSermon, serviceLike, sermonMatches } from "../lib/sermon";

const visible = (board: string) => and(eq(posts.board, board), eq(posts.status, "published"), isNull(posts.deletedAt));

export const PAGE_SIZE: Record<string, number> = { gallery: 12, story: 12, bulletin: 15, sermon: 12 };
export const pageSizeOf = (board: string) => PAGE_SIZE[board] ?? DEFAULT_PAGE_SIZE;
/** 주보는 1쪽 첫 칸을 "이번 주" 카드가 2칸 차지해서 1쪽만 한 개 적다(5열×3줄 = 15칸). */
export const firstPageSizeOf = (board: string) => (board === "bulletin" ? pageSizeOf(board) - 1 : pageSizeOf(board));

/** 게시판 한 쪽(최신 글부터) + 대표 사진 + 사진 수 + 전체 쪽 수. year = "2026" 이면 그 해 글만 */
export async function listPosts(board: string, page: number, year?: string, size?: number, service?: string, q?: string) {
  const db = await getDb();
  // 갤러리·주보는 정해진 칸 수, 그 밖의 글 목록은 방문자가 고른 수(기본 10)
  size = PAGE_SIZE[board] ? PAGE_SIZE[board] : (size ?? pageSizeOf(board));
  // 말씀나눔: 예배 구분(주일예배 등)으로 거른다. 구분 값은 본문 칸 JSON 안에 있다
  const where = and(visible(board), year ? like(posts.date, `${year}-%`) : undefined, service ? like(posts.body, serviceLike(service)) : undefined);
  const cols = {
    id: posts.id, title: posts.title, date: posts.date, summary: posts.summary,
    sermonBody: sql<string | null>`case when ${posts.board} = 'sermon' then ${posts.body} end`, thumbKey: media.thumbKey, coverKey: media.storageKey,
    photoCount: sql<number>`(select count(*) from ${postMedia} where ${postMedia.postId} = ${posts.id})`,
  };
  const needle = q?.trim();
  if (needle && board === "sermon") {
    // 말씀나눔 검색: 제목·본문(성경 구절)·설교자는 본문 칸 JSON 안이라, 그 구분(·연도)의 글을 모두 읽어 걸러낸 뒤 쪽을 나눈다
    const all = await db.select(cols).from(posts).leftJoin(media, eq(media.id, posts.coverMediaId)).where(where).orderBy(desc(posts.date), desc(posts.createdAt)).limit(500);
    const hit = all.filter((r) => sermonMatches(needle, { title: r.title, date: r.date, body: r.sermonBody }));
    const pageCount = Math.max(1, Math.ceil(hit.length / size));
    const cur = Math.min(Math.max(1, page), pageCount);
    return { rows: hit.slice((cur - 1) * size, cur * size), page: cur, pageCount, total: hit.length };
  }
  const total = (await db.select({ n: count() }).from(posts).where(where).get())?.n ?? 0;
  const first = board === "bulletin" ? size - 1 : size;
  const pageCount = total <= first ? 1 : 1 + Math.ceil((total - first) / size);
  const cur = Math.min(Math.max(1, page), pageCount);
  const limit = cur === 1 ? first : size;
  const offset = cur === 1 ? 0 : first + (cur - 2) * size;
  const rows = await db
    .select(cols)
    .from(posts)
    .leftJoin(media, eq(media.id, posts.coverMediaId))
    .where(where)
    .orderBy(desc(posts.date), desc(posts.createdAt))
    .limit(limit)
    .offset(offset);
  return { rows, page: cur, pageCount, total };
}

/** 글이 있는 연도들(최신 연도부터). 연도 탭에 쓴다 */
export async function listYears(board: string, service?: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db
    .select({ y: sql<string>`substr(${posts.date}, 1, 4)` })
    .from(posts)
    .where(and(visible(board), service ? like(posts.body, serviceLike(service)) : undefined))
    .groupBy(sql`substr(${posts.date}, 1, 4)`)
    .orderBy(desc(sql`substr(${posts.date}, 1, 4)`));
  return rows.map((r) => r.y).filter((y) => /^\d{4}$/.test(y));
}

/** 글 한 건 + 사진(순서대로) + 이전/다음 글 */
export async function getPost(board: string, id: string) {
  const db = await getDb();
  const post = await db.select().from(posts).where(and(visible(board), eq(posts.id, id))).get();
  if (!post) return null;
  const images = await db
    .select({ key: media.storageKey, thumbKey: media.thumbKey, alt: media.alt, width: media.width, height: media.height })
    .from(postMedia)
    .innerJoin(media, eq(media.id, postMedia.mediaId))
    .where(eq(postMedia.postId, id))
    .orderBy(asc(postMedia.sort));
  // 말씀나눔은 같은 예배 구분 안에서 이전/다음 글을 잇는다
  const service = board === "sermon" ? decodeSermon(post.body)?.service : undefined;
  const ids = await db.select({ id: posts.id, title: posts.title }).from(posts).where(and(visible(board), service ? like(posts.body, serviceLike(service)) : undefined)).orderBy(desc(posts.date), desc(posts.createdAt)).limit(500);
  const i = ids.findIndex((p) => p.id === id);
  return { post, images, newer: i > 0 ? ids[i - 1] : null, older: i >= 0 && i < ids.length - 1 ? ids[i + 1] : null };
}

export const mediaUrl = (key: string) => `/media/${key.split("/").map(encodeURIComponent).join("/")}`;
