import cfg from "./church.config.json";
import { EDITABLE_GROUP_IDS } from "./lib/subpages";

export type SubMenu = { label: string; href: string };
export type QuickLink = { label: string; href: string; image?: string; feature?: string };
export type MenuItem = { id: string; label: string; href: string; feature?: string; children?: SubMenu[] };
export type ChurchConfig = {
  id: string;
  name: string;
  tagline?: string;
  contact?: { phone?: string; address?: string; fax?: string; email?: string };
  /** 바닥글 SNS 바로가기(https 주소만) */
  links?: { youtube?: string; band?: string };
  /** 설립일 "1990" 또는 "1990-05-01" (바닥글의 설립·주년 표시) */
  founded?: string;
  logo?: { src: string; alt?: string };
  theme: { primary: string; accent: string; background: string; font?: "sans" | "serif" };
  menus: MenuItem[];
  quickLinks?: QuickLink[];
  boards: string[];
  /** 주보 PDF 변환 설정(기본 폭 1600px, 화질 0.75, 최대 8쪽) */
  bulletin?: { pageWidth?: number; quality?: number; maxPages?: number };
  features?: Record<string, boolean>;
};

export const church = cfg as ChurchConfig;

export const featureOn = (name: string) => church.features?.[name] === true;
export const hasBoard = (id: string) => church.boards.includes(id);
const boardClosed = (href: string) => {
  const seg = href.split("?")[0].split("/")[1];
  return BOARD_IDS.includes(seg) && !hasBoard(seg);
};

/**
 * 안내 페이지 주소. 설정 파일의 메뉴 주소 `/p/<대>/<소>` 는 "안내 페이지"라는 표시이고, 화면에는 `/<대>/<소>` 를 쓴다.
 * 전용 화면 폴더와 겹치는 첫 마디, 메뉴에 없는 안내 페이지는 `/p/` 주소 그대로다.
 */
const RESERVED = ["about", "worship", "admin", "api", "p", "media", "icons"];
const INFO_HREF = /^\/p\/([a-z0-9-]+)\/([a-z0-9-]+)$/;
const infoSlugs = new Set(
  church.menus.flatMap((m) => [m.href, ...(m.children ?? []).map((c) => c.href)]).flatMap((h) => {
    const x = INFO_HREF.exec(h);
    return x && !RESERVED.includes(x[1]) ? [`${x[1]}/${x[2]}`] : [];
  }),
);
/** 하위 메뉴를 관리자가 늘리는 묶음(공동체)은 `/<묶음>/<영문 주소>` 가 모두 안내 페이지다 */
const isInfoSlug = (slug: string) => infoSlugs.has(slug) || EDITABLE_GROUP_IDS.some((g) => new RegExp(`^${g}/[a-z0-9-]+$`).test(slug));
export const infoHref = (slug: string) => (isInfoSlug(slug) ? `/${slug}` : `/p/${slug}`);
export const cleanHref = (href: string) => (href.startsWith("/p/") ? infoHref(href.slice(3)) : href);
/** 새 주소가 메뉴의 안내 페이지면 그 이름 */
export const infoSlug = (pathname: string) => (isInfoSlug(pathname.slice(1)) ? pathname.slice(1) : undefined);

/** 기능이 꺼진 항목, 설정에 없는 게시판으로 가는 항목(하위 포함)은 메뉴에서 뺀다. 하위가 모두 사라진 묶음도 뺀다 */
export const visibleMenus = (): MenuItem[] =>
  church.menus
    .filter((m) => !(m.feature && !featureOn(m.feature)))
    .map((m) => (m.children ? { ...m, children: m.children.filter((c) => !boardClosed(c.href)) } : m))
    .filter((m) => (m.children ? m.children.length > 0 : !boardClosed(m.href)))
    // 주소 바꾸기는 닫힌 게시판을 거른 뒤에(`/mission/…` 안내 페이지가 선교 게시판으로 오인되지 않게)
    .map((m) => ({ ...m, href: cleanHref(m.href), ...(m.children ? { children: m.children.map((c) => ({ ...c, href: cleanHref(c.href) })) } : {}) }));

/** 홈 바로가기(최대 6칸). 꺼진 기능·닫힌 게시판 항목은 뺀다 */
export const visibleQuickLinks = (): QuickLink[] =>
  (church.quickLinks ?? []).filter((q) => !(q.feature && !featureOn(q.feature)) && !boardClosed(q.href)).slice(0, 6).map((q) => ({ ...q, href: cleanHref(q.href) }));

/** 현재 주소가 속한 메뉴 묶음(사이드 탭용). 없으면 null */
export function groupFor(pathname: string): MenuItem | null {
  return visibleMenus().find((m) => m.children?.some((c) => c.href === pathname) || m.href === pathname) ?? null;
}

/** 게시판으로 쓸 수 있는 고정 주소(회의 B). 설정의 boards는 이 중에서 고른다 */
export const BOARD_IDS = ["bulletin", "news", "gallery", "mission", "notice", "story", "sermon"];

/** 대표 색의 보색(색상환 반대편). 카드 바탕처럼 대표 색과 어울리되 구분되는 색에 쓴다 */
export function complementOf(hex: string): string {
  const n = hex.replace("#", "");
  const full = n.length === 3 ? n.replace(/./g, "$&$&") : n;
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = ((h * 60 + 360) % 360 + 180) % 360;
  const l = (max + min) / 2, s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  // 너무 어둡거나 칙칙하지 않게 채도·밝기를 범위 안으로
  const S = Math.min(Math.max(s, 0.55), 0.8), L = Math.min(Math.max(l, 0.5), 0.58);
  const f = (k: number) => { const a = (k + h / 30) % 12; const v = L - S * Math.min(L, 1 - L) * Math.max(-1, Math.min(a - 3, 9 - a, 1)); return Math.round(v * 255).toString(16).padStart(2, "0"); };
  return `#${f(0)}${f(8)}${f(4)}`;
}

/** 배경 색 위에 대비가 더 큰 글자색(검정/흰색). WCAG 상대 휘도 기준 */
export function readableOn(hex: string): "#000000" | "#ffffff" {
  const n = hex.replace("#", "");
  const full = n.length === 3 ? n.replace(/./g, "$&$&") : n;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // 검정·흰 글자의 대비가 같아지는 휘도 경계(약 0.179)보다 밝으면 검정, 어두우면 흰색
  return L > 0.179 ? "#000000" : "#ffffff";
}
