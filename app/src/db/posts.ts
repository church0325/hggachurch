import { getDb } from "./client";
import { C, type PostDoc } from "./schema";
import { DEFAULT_PAGE_SIZE } from "../lib/board-view";
import { decodeSermon, sermonMatches } from "../lib/sermon";
import type { Where } from "../server/store";

/** 방문자에게 보이는 글: 게시됨(삭제한 글은 상태가 hidden 이라 걸리지 않는다) */
const visible = (board: string, year?: string, service?: string): Where[] => [
  ["board", "==", board], ["status", "==", "published"],
  ...(year ? ([["date", ">=", `${year}-`], ["date", "<", `${Number(year) + 1}-`]] as Where[]) : []),
  ...(service ? ([["service", "==", service]] as Where[]) : []),
];
const NEWEST = [["date", "desc"], ["createdAt", "desc"]] as [string, "desc"][];

export const PAGE_SIZE: Record<string, number> = { gallery: 12, story: 12, bulletin: 15, sermon: 12 };
export const pageSizeOf = (board: string) => PAGE_SIZE[board] ?? DEFAULT_PAGE_SIZE;
/** 주보는 1쪽 첫 칸을 "이번 주" 카드가 2칸 차지해서 1쪽만 한 개 적다(5열×3줄 = 15칸). */
export const firstPageSizeOf = (board: string) => (board === "bulletin" ? pageSizeOf(board) - 1 : pageSizeOf(board));

const row = (p: PostDoc) => ({
  id: p.id, title: p.title, date: p.date, summary: p.summary,
  sermonBody: p.board === "sermon" ? p.body : null,
  thumbKey: p.cover?.thumbKey ?? null, coverKey: p.cover?.key ?? null, photoCount: p.photoCount ?? 0,
});

/** 게시판 한 쪽(최신 글부터) + 대표 사진 + 사진 수 + 전체 쪽 수. year = "2026" 이면 그 해 글만 */
export async function listPosts(board: string, page: number, year?: string, size?: number, service?: string, q?: string) {
  const db = await getDb();
  // 갤러리·주보는 정해진 칸 수, 그 밖의 글 목록은 방문자가 고른 수(기본 10)
  size = PAGE_SIZE[board] ? PAGE_SIZE[board] : (size ?? pageSizeOf(board));
  const where = visible(board, year, service);
  const needle = q?.trim();
  if (needle && board === "sermon") {
    // 말씀나눔 검색: 제목·본문(성경 구절)·설교자는 본문 칸 JSON 안이라, 그 구분(·연도)의 글을 모두 읽어 걸러낸 뒤 쪽을 나눈다
    const all = (await db.list(C.posts, { where, order: NEWEST, limit: 500 })).map((d) => row(d as unknown as PostDoc));
    const hit = all.filter((r) => sermonMatches(needle, { title: r.title, date: r.date, body: r.sermonBody }));
    const pageCount = Math.max(1, Math.ceil(hit.length / size));
    const cur = Math.min(Math.max(1, page), pageCount);
    return { rows: hit.slice((cur - 1) * size, cur * size), page: cur, pageCount, total: hit.length };
  }
  const total = await db.count(C.posts, where);
  const first = board === "bulletin" ? size - 1 : size;
  const pageCount = total <= first ? 1 : 1 + Math.ceil((total - first) / size);
  const cur = Math.min(Math.max(1, page), pageCount);
  const limit = cur === 1 ? first : size;
  const offset = cur === 1 ? 0 : first + (cur - 2) * size;
  const rows = (await db.list(C.posts, { where, order: NEWEST, limit, offset })).map((d) => row(d as unknown as PostDoc));
  return { rows, page: cur, pageCount, total };
}

/** 글이 있는 연도들(최신 연도부터). 연도 탭에 쓴다. 글을 쓸 때 미리 집계해 둔 문서(boardMeta) 하나만 읽는다 */
export async function listYears(board: string, service?: string): Promise<string[]> {
  const meta = await (await getDb()).get(C.boardMeta, board);
  const counts = (service ? meta?.services?.[service] : meta?.years) as Record<string, number> | undefined;
  return Object.keys(counts ?? {}).filter((y) => /^\d{4}$/.test(y) && counts![y] > 0).sort().reverse();
}

/** 글 한 건 + 사진(순서대로) + 이전/다음 글 */
export async function getPost(board: string, id: string) {
  const db = await getDb();
  const doc = await db.get(C.posts, id);
  if (!doc || doc.board !== board || doc.status !== "published") return null;
  const post = doc as unknown as PostDoc;
  const images = (post.images ?? []).map((i) => ({ key: i.key, thumbKey: i.thumbKey, alt: i.alt, width: i.width, height: i.height }));
  // 말씀나눔은 같은 예배 구분 안에서 이전/다음 글을 잇는다
  const service = board === "sermon" ? decodeSermon(post.body)?.service : undefined;
  const where = visible(board, undefined, service);
  const at = [post.date, post.createdAt];
  const [newer, older] = await Promise.all([
    db.list(C.posts, { where, order: [["date", "asc"], ["createdAt", "asc"]], startAfter: at, limit: 1 }),
    db.list(C.posts, { where, order: NEWEST, startAfter: at, limit: 1 }),
  ]);
  const ref = (d?: { id: string; title?: string }) => (d ? { id: d.id, title: d.title as string } : null);
  return { post, images, newer: ref(newer[0]), older: ref(older[0]) };
}

export const mediaUrl = (key: string) => `/media/${key.split("/").map(encodeURIComponent).join("/")}`;
