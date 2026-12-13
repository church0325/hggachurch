/**
 * 홈의 "교회소개 · 표어 포스터" 구역(저장 키 `home-poster`).
 * 왼쪽 40% = 교회소개(글 + 사진, CSS 카드), 오른쪽 60% = 교회 표어 포스터(사진 한 장). 높이는 고정(PC)이다.
 */
import type { IconName } from "./quick-icon";

export type PosterIntroItem = { text: string };
export type HomePoster = {
  introTitle?: string; introSub?: string; introItems?: PosterIntroItem[]; introIcon?: string; introImage?: string; introImageAlt?: string; /** 비우면 제목만 명조(예배 시간 카드와 같은 모양), sans = 모두 고딕, serif = 모두 명조 */ introFont?: "sans" | "serif";
  mottoImage?: string; mottoImageAlt?: string;
};

/** 관리자가 고를 수 있는 배지 아이콘(비우면 글에 맞게 자동) */
export const POSTER_ICONS: { value: IconName; label: string }[] = [
  { value: "church", label: "교회" }, { value: "heart", label: "하트" }, { value: "hand-heart", label: "섬김" }, { value: "users", label: "공동체" },
  { value: "book-open", label: "성경" }, { value: "globe", label: "선교" }, { value: "info", label: "안내" }, { value: "gift", label: "선물" }, { value: "bell", label: "알림" }, { value: "landmark", label: "건물" },
];
const ICON_VALUES = new Set<string>(POSTER_ICONS.map((i) => i.value));

const BY_TEXT: [RegExp, IconName][] = [
  [/교회|교단|총회|예배|성전|노회/, "church"],
  [/성경|말씀|복음|기도|찬양/, "book-open"],
  [/선교|열방|세계/, "globe"],
  [/섬김|봉사|나눔|구제/, "hand-heart"],
  [/공동체|성도|가족|이웃/, "users"],
  [/사랑|평강|평안|기원|축복|환영|방문|감사|은혜/, "heart"],
];

/** 카드 위 원형 배지의 아이콘: 관리자가 고른 것이 있으면 그것, 없으면 글의 낱말로 자동, 모르면 교회 */
export function posterIcon(text: string, chosen?: string): IconName {
  if (chosen && ICON_VALUES.has(chosen)) return chosen as IconName;
  return BY_TEXT.find(([re]) => re.test(text))?.[1] ?? "church";
}

/** 고정 높이 안에 들어가도록 글자 크기 단계를 글 길이로 정한다(1 = 기본, 3 = 가장 작게). 사진이 있으면 글 자리가 줄어 한 단계 더 작게 */
export function bodyScale(items: PosterIntroItem[], hasImage: boolean): 1 | 2 | 3 {
  const n = items.reduce((s, i) => s + Array.from(i.text ?? "").length, 0) + items.length * 12;
  const base = n <= 130 ? 1 : n <= 220 ? 2 : 3;
  return Math.min(3, base + (hasImage ? 1 : 0)) as 1 | 2 | 3;
}
export function titleScale(title: string, hasImage: boolean): 1 | 2 | 3 {
  const n = Array.from(title).length;
  const base = n <= 14 ? 1 : n <= 24 ? 2 : 3;
  return Math.min(3, base + (hasImage && n > 14 ? 1 : 0)) as 1 | 2 | 3;
}

/** 보일 내용이 하나라도 있는가(없으면 구역을 그리지 않는다) */
export function hasPoster(p: HomePoster | null | undefined): boolean {
  if (!p) return false;
  return !!(p.introTitle?.trim() || p.introSub?.trim() || p.introItems?.some((i) => i.text?.trim()) || p.mottoImage);
}
