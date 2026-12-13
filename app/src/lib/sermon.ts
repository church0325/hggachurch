/**
 * 말씀나눔(sermon) 게시판: 유튜브 주소 전용 글. 글 테이블에 새 칸을 만들지 않고(기존 DB를 건드리지 않으려고)
 * 본문(body) 칸에 아래 네 값을 JSON 한 줄로 저장한다. 읽고 쓰는 곳은 이 파일뿐이다.
 */
import { youtubeId } from "./youtube";

export const SERMON_BOARD = "sermon";
export type Sermon = { youtube: string; scripture: string; preacher: string; service: string; /** 절기구분(선택): 목록에서 고르거나 직접 입력 */ season?: string };

/** 절기구분 기본 목록(입력 칸에서 고를 수 있다. 목록에 없는 절기는 직접 쓰면 되고, 한 번 쓴 절기는 다음부터 목록에 함께 나온다) */
export const DEFAULT_SEASONS = ["신년주일", "종려주일", "부활주일", "맥추감사주일", "추수감사주일", "성탄주일", "성탄절", "송구영신예배"];
export const SEASON_MAX = 20;
/** 기본 목록 + 이미 쓴 절기(중복 없이, 기본 목록 먼저) */
export const seasonOptions = (used: string[]): string[] => [...new Set([...DEFAULT_SEASONS, ...used.map((s) => s.trim()).filter(Boolean)])];

export const SERVICE_SLUG = /^[a-z0-9-]{1,30}$/;

/** 글 본문 칸에 넣을 JSON(키 순서가 늘 같아서 service 로 걸러 찾을 수 있다) */
export const encodeSermon = (s: Sermon): string =>
  JSON.stringify({ youtube: s.youtube, scripture: s.scripture, preacher: s.preacher, service: s.service, ...(s.season?.trim() ? { season: s.season.trim() } : {}) });

/** 본문 칸 → 말씀나눔 값. 모양이 맞지 않으면 null */
export function decodeSermon(body: string | null | undefined): Sermon | null {
  if (!body) return null;
  try {
    const v = JSON.parse(body) as Record<string, unknown>;
    const str = (k: string) => (typeof v[k] === "string" ? (v[k] as string) : "");
    const season = str("season");
    return { youtube: str("youtube"), scripture: str("scripture"), preacher: str("preacher"), service: str("service"), ...(season ? { season } : {}) };
  } catch { return null; }
}

/** 예배 구분으로 글을 찾는 SQL LIKE 무늬(구분 주소는 영문 소문자·숫자·하이픈이라 안전하다) */
export const serviceLike = (service: string): string => `%"service":"${service}"%`;

/** 저장 전 확인. 문제가 있으면 칸별 안내를 돌려준다 */
export function validateSermon(raw: Sermon, services: string[] | null): { ok: true; value: Sermon } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const id = youtubeId(raw.youtube);
  if (!id) errors.youtube = "유튜브 주소를 확인해 주세요. (예: https://youtu.be/영상번호)";
  const scripture = raw.scripture.trim(), preacher = raw.preacher.trim();
  if (scripture.length > 40) errors.scripture = "본문은 40자까지 적을 수 있습니다.";
  if (preacher.length > 20) errors.preacher = "설교자는 20자까지 적을 수 있습니다.";
  const season = (raw.season ?? "").trim();
  if (season.length > SEASON_MAX) errors.season = `절기구분은 ${SEASON_MAX}자까지 적을 수 있습니다.`;
  if (/["\\<>]/.test(season)) errors.season = "절기구분에 쓸 수 없는 글자(따옴표·<·>·\\)가 있습니다.";
  if (!SERVICE_SLUG.test(raw.service) || (services && !services.includes(raw.service))) errors.service = "예배 구분을 골라 주세요.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { youtube: `https://youtu.be/${id}`, scripture, preacher, service: raw.service, ...(season ? { season } : {}) } };
}

/** 유튜브가 만들어 주는 썸네일 주소. 큰 것(maxres)이 없는 영상은 hq 로 바꿔 쓴다 */
export const sermonThumb = (id: string, size: "max" | "hq" = "max") => `https://i.ytimg.com/vi/${id}/${size === "max" ? "maxresdefault" : "hqdefault"}.jpg`;

/**
 * 목록 검색(자동 필터링): 제목·본문(성경 구절)·설교자·절기·날짜에서 찾는다. 대소문자·띄어쓰기는 가리지 않고(요3:16 = 요 3:16),
 * 띄어 쓴 낱말은 모두 들어 있어야 한다. 날짜는 2026-12-06 · 2026년 12월 6일 · 12월 6일 어느 모양으로 써도 된다.
 */
export function sermonMatches(q: string, row: { title: string; date: string; body: string | null | undefined }): boolean {
  const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(row.date);
  const dates = m ? `${row.date} ${m[1]}년${+m[2]}월${+m[3]}일 ${+m[2]}월${+m[3]}일` : row.date;
  const s = decodeSermon(row.body);
  const hay = [row.title, s?.scripture, s?.preacher, s?.season, dates].filter(Boolean).join(" ").toLowerCase().replace(/\s+/g, "");
  return tokens.every((t) => hay.includes(t));
}
