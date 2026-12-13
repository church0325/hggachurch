/** 게시판 화면(교회소식·갤러리) 공통 작은 함수들 */

export type SplitDate = { year: string; month: number; day: number; mm: string; dd: string; label: string; full: string };

/** "2026-12-08" → 연·월·일. 없는 날짜면 null */
export function splitDate(d: string): SplitDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d);
  if (!m) return null;
  const month = +m[2], day = +m[3];
  const t = new Date(Date.UTC(+m[1], month - 1, day));
  if (t.getUTCFullYear() !== +m[1] || t.getUTCMonth() !== month - 1 || t.getUTCDate() !== day) return null;
  return { year: m[1], month, day, mm: m[2], dd: m[3], label: `${month}월 ${day}일`, full: `${m[1]}년 ${month}월 ${day}일` };
}

/** 주소의 ?year= 값: 있는 연도일 때만 쓰고, 아니면 전체(undefined) */
export const parseYear = (raw: string | undefined, years: string[]) => (raw && years.includes(raw) ? raw : undefined);

/** 쪽 번호 주소. 1쪽은 기본 주소, 기본 주소에 ?가 있으면 &로 잇는다 */
export const pagerHref = (basePath: string, n: number) => (n === 1 ? basePath : `${basePath}${basePath.includes("?") ? "&" : "?"}page=${n}`);

/** 사진 넘기기(처음과 끝은 이어짐) */
export const stepIndex = (i: number, d: -1 | 1, n: number) => (n <= 0 ? 0 : (i + d + n) % n);

/** 갤러리 유형 게시판(사진 중심: 앨범 카드 목록 + 사진 뷰어 상세). 선교이야기(story)가 갤러리와 같은 방식이다 */
export const GALLERY_BOARDS = ["gallery", "story"] as const;
export const isGalleryBoard = (board: string) => (GALLERY_BOARDS as readonly string[]).includes(board);

/** 한 쪽에 보일 글 수: 기본 10, 방문자가 10·20·30 중에서 고른다(주소의 ?size=) */
export const PAGE_SIZES = [5, 10, 20] as const;
export const DEFAULT_PAGE_SIZE = 5;
export const parseSize = (raw: string | undefined): number => PAGE_SIZES.find((n) => String(n) === raw) ?? DEFAULT_PAGE_SIZE;

/** 게시판 주소 만들기: ?year=·?size= 를 잇고, 기본값(전체·10개)은 주소에 남기지 않는다 */
export function boardQuery(base: string, o: { year?: string; size?: number }): string {
  const q = [o.year ? `year=${o.year}` : "", o.size && o.size !== DEFAULT_PAGE_SIZE ? `size=${o.size}` : ""].filter(Boolean).join("&");
  return q ? `${base}${base.includes("?") ? "&" : "?"}${q}` : base;
}

/** 사진 보기 자동 슬라이드: 기본 켬, 4초마다 넘김. 열면 가운데 토스트를 1초 보인다 */
export const AUTO_SLIDE_MS = 4000;
export const SLIDE_TOAST_MS = 1000;
export const SLIDE_TOAST_TEXT = "자동 슬라이드 실행됩니다.";
/** 사진이 둘 이상이고 "움직임 줄이기" 설정이 아닐 때만 자동으로 시작한다 */
export const canAutoSlide = (n: number, reducedMotion: boolean) => n >= 2 && !reducedMotion;
