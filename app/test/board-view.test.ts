import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { pagerHref, parseYear, splitDate, stepIndex } from "../src/lib/board-view";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("날짜 나누기: 2026-12-08 → 연·월·일(숫자와 두 자리), 잘못된 값은 null", () => {
  assert.deepEqual(splitDate("2026-12-08"), { year: "2026", month: 12, day: 8, mm: "12", dd: "08", label: "12월 8일", full: "2026년 12월 8일" });
  assert.equal(splitDate("2026-13-01"), null);
  assert.equal(splitDate("2026-02-30"), null);
  assert.equal(splitDate("abc"), null);
});

test("연도 탭 값: 목록에 있는 연도만 받고 나머지는 전체(undefined)", () => {
  assert.equal(parseYear("2025", ["2026", "2025"]), "2025");
  assert.equal(parseYear("1999", ["2026", "2025"]), undefined);
  assert.equal(parseYear(undefined, ["2026"]), undefined);
  assert.equal(parseYear("2025; drop", ["2025"]), undefined);
});

test("쪽 번호 주소: 1쪽은 기본 주소, 이미 ?가 있으면 &로 잇는다", () => {
  assert.equal(pagerHref("/news", 1), "/news");
  assert.equal(pagerHref("/news", 3), "/news?page=3");
  assert.equal(pagerHref("/news?year=2025", 1), "/news?year=2025");
  assert.equal(pagerHref("/news?year=2025", 2), "/news?year=2025&page=2");
});

test("사진 넘기기: 처음·끝에서 돌아 이어진다", () => {
  assert.equal(stepIndex(0, -1, 5), 4);
  assert.equal(stepIndex(4, 1, 5), 0);
  assert.equal(stepIndex(2, 1, 5), 3);
  assert.equal(stepIndex(0, 1, 1), 0);
});

test("교회소식 목록: 최신 글 대표 카드 + 날짜 카드 줄, 갤러리는 앨범 카드(사진 수 배지), 연도 탭", () => {
  const board = read("app/[board]/page.tsx");
  for (const c of ["NewsFeed", "GalleryGrid", "YearTabs", "bd-empty"]) assert.match(board, new RegExp(c), c);
  for (const c of ["nw-feature", "nw-item"]) assert.match(read("components/site/news-list.tsx"), new RegExp(c), c);
  for (const c of ["gl-card", "gl-count"]) assert.match(read("components/site/gallery-grid.tsx"), new RegExp(c), c);
  assert.match(board, /bl-grid/, "주보 화면은 그대로");
  assert.match(read("components/site/year-tabs.tsx"), /aria-current/);
  assert.match(read("components/site/pagination.tsx"), /pagerHref/);
});

test("글 상세: 사진은 페이지 안 라이트박스(주보는 제외), 키보드·스와이프·원본 열기", () => {
  const post = read("app/[board]/[id]/page.tsx");
  assert.match(post, /PhotoLightbox/);
  assert.match(post, /bulletin-pages/, "주보 화면은 그대로");
  const lb = read("components/site/photo-lightbox.tsx");
  assert.match(lb, /^"use client"/);
  for (const c of ["Escape", "ArrowLeft", "ArrowRight", "onTouchStart", "aria-modal", "원본 열기", "stepIndex"]) assert.match(lb, new RegExp(c), c);
});

test("목록 질의: 연도 거름·사진 수를 함께 준다", () => {
  const q = read("src/db/posts.ts");
  assert.match(q, /photoCount/);
  assert.match(q, /export async function listYears/);
});

test("교회소식 등 갤러리가 아닌 글의 사진은 한 줄에 한 장, 본문 폭에 꽉 차게(작은 격자 아님)", () => {
  const post = read("app/[board]/[id]/page.tsx");
  assert.match(post, /layout=\{isGalleryBoard\(board\) \? "viewer" : "full"\}/);
  const lb = read("components/site/photo-lightbox.tsx");
  assert.match(lb, /lb-full/);
  const css = read("app/globals.css");
  assert.match(css, /\.lb-full\s*\{[^}]*grid-template-columns:\s*1fr/);
  assert.match(css, /\.lb-full img\s*\{[^}]*width:\s*100%/);
});

test("한 쪽 글 수: 기본 5, 선택 5·10·20만 받는다", async () => {
  const { PAGE_SIZES, parseSize, boardQuery, DEFAULT_PAGE_SIZE } = await import("../src/lib/board-view");
  assert.deepEqual([...PAGE_SIZES], [5, 10, 20]);
  assert.equal(DEFAULT_PAGE_SIZE, 5);
  assert.equal(parseSize(undefined), 5);
  assert.equal(parseSize("10"), 10);
  assert.equal(parseSize("20"), 20);
  for (const bad of ["15", "30", "0", "-10", "abc", "20abc", "", "1000"]) assert.equal(parseSize(bad), 5, bad);
  assert.equal(boardQuery("/news", {}), "/news");
  assert.equal(boardQuery("/news", { year: "2025" }), "/news?year=2025");
  assert.equal(boardQuery("/news", { size: 20 }), "/news?size=20");
  assert.equal(boardQuery("/news", { size: 5 }), "/news", "기본값은 주소에 남기지 않는다");
  assert.equal(boardQuery("/news", { year: "2025", size: 10 }), "/news?year=2025&size=10");
  assert.equal(boardQuery("/sermon?s=sunday", { year: "2025" }), "/sermon?s=sunday&year=2025", "이미 ?가 있으면 &로 잇는다");
});

test("교회소식 목록: 기본 5개, 5·10·20개 보기 선택이 연도·쪽 이동에도 유지된다", () => {
  const q = read("src/db/posts.ts");
  assert.match(q, /pageSizeOf = \(board: string\) => PAGE_SIZE\[board\] \?\? DEFAULT_PAGE_SIZE/);
  assert.match(q, /listPosts\(board: string, page: number, year\?: string, size\?: number, service\?: string, q\?: string\)/);
  const board = read("app/[board]/page.tsx");
  assert.match(board, /PageSizeTabs/);
  assert.match(board, /parseSize\(sp\.size\)/);
  assert.match(board, /boardQuery\(boardPath/);
  assert.match(read("components/site/year-tabs.tsx"), /boardQuery/);
  assert.match(read("components/site/page-size-tabs.tsx"), /aria-current/);
});

test("사진 보기 좌우 화살표: 대표 색 원형 단추 + 굵고 큰 화살표(SVG)", () => {
  const lb = read("components/site/photo-lightbox.tsx");
  assert.match(lb, /<Chevron dir="prev" \/>/);
  assert.match(read("components/site/chevron.tsx"), /strokeWidth="3\.5"/);
  assert.ok(!lb.includes(">‹<") && !lb.includes(">›<"), "작은 글자 화살표 삭제");
  const css = read("app/globals.css");
  const rule = /\.lb \.lb-nav \{([^}]*)\}/.exec(css)![1];
  assert.match(rule, /border-radius:\s*50%/);
  assert.match(rule, /background:\s*var\(--primary\)/);
  assert.match(rule, /color:\s*var\(--on-primary\)/);
  assert.match(rule, /width:\s*64px/);
});

test("쪽 이동 화살표: 사진 보기 화살표와 같은 대표 색 원형 단추 + 굵은 SVG 화살표(공통 부품)", () => {
  const shared = read("components/site/chevron.tsx");
  assert.match(shared, /strokeWidth="3\.5"/);
  assert.match(read("components/site/photo-lightbox.tsx"), /from "\.\/chevron"/);
  const pg = read("components/site/pagination.tsx");
  assert.match(pg, /from "\.\/chevron"/);
  assert.ok(!pg.includes(">‹<") && !pg.includes(">›<"), "작은 글자 화살표 삭제");
  assert.match(pg, /pg-arrow/);
  const css = read("app/globals.css");
  const rule = /\.pager \.pg-arrow \{([^}]*)\}/.exec(css)![1];
  assert.match(rule, /border-radius:\s*50%/);
  assert.match(rule, /background:\s*var\(--primary\)/);
  assert.match(rule, /color:\s*var\(--on-primary\)/);
});

test("갤러리 상세: 큰 사진 한 장씩 넘겨 보는 뷰어 + 아래 썸네일 줄, 큰 화면은 라이트박스로", () => {
  const lb = read("components/site/photo-lightbox.tsx");
  assert.match(lb, /layout === "viewer"/);
  for (const c of ["gv-stage", "gv-main", "gv-nav", "gv-thumbs", "gv-count"]) assert.match(lb, new RegExp(c), c);
  assert.match(lb, /aria-current/);
  assert.match(lb, /onKeyDown/);
  const css = read("app/globals.css");
  const nav = /\.gv-nav \{([^}]*)\}/.exec(css)![1];
  assert.match(nav, /border-radius:\s*50%/);
  assert.match(nav, /background:\s*var\(--primary\)/);
  assert.match(css, /\.gv-thumbs/);
  assert.match(css, /\.gv-thumbs [^{]*\[aria-current="true"\]/);
});

test("자동 슬라이드: 기본 켬(4초 간격), 사진이 둘 이상일 때만, 움직임 줄이기면 꺼진 채 시작", async () => {
  const { AUTO_SLIDE_MS, SLIDE_TOAST_MS, SLIDE_TOAST_TEXT, canAutoSlide } = await import("../src/lib/board-view");
  assert.equal(AUTO_SLIDE_MS, 4000);
  assert.equal(SLIDE_TOAST_MS, 1000);
  assert.equal(SLIDE_TOAST_TEXT, "자동 슬라이드 실행됩니다.");
  assert.equal(canAutoSlide(5, false), true);
  assert.equal(canAutoSlide(2, false), true);
  assert.equal(canAutoSlide(1, false), false);
  assert.equal(canAutoSlide(0, false), false);
  assert.equal(canAutoSlide(5, true), false);
});

test("사진 보기: 열면 자동 슬라이드 + 가운데 토스트 1초, 멈춤/재생 단추, 직접 넘기면 타이머를 다시 시작", () => {
  const lb = read("components/site/photo-lightbox.tsx");
  for (const c of ["canAutoSlide", "AUTO_SLIDE_MS", "SLIDE_TOAST_MS", "SLIDE_TOAST_TEXT", "<Toast ", "lb-play", "setInterval", "document.hidden"]) assert.match(lb, new RegExp(c), c);
  assert.match(lb, /aria-pressed/);
  assert.match(read("components/site/toast.tsx"), /role="status"/);
});

test("사진 보기 닫기(X) 단추: 화살표와 같은 크기·대표 색 원형 + 굵은 SVG X", () => {
  const shared = read("components/site/chevron.tsx");
  assert.match(shared, /export function CloseIcon/);
  assert.match(shared, /strokeWidth="3\.5"/);
  const lb = read("components/site/photo-lightbox.tsx");
  assert.match(lb, /<CloseIcon \/>/);
  assert.ok(!lb.includes(">✕<"), "글자 X 삭제");
  const css = read("app/globals.css");
  const rule = /\.lb \.lb-close \{([^}]*)\}/.exec(css)![1];
  assert.match(rule, /width:\s*64px/);
  assert.match(rule, /height:\s*64px/);
  assert.match(rule, /border-radius:\s*50%/);
  assert.match(rule, /background:\s*var\(--primary\)/);
  assert.match(rule, /color:\s*var\(--on-primary\)/);
});
