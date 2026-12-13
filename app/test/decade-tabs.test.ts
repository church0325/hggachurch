import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { decadesOf, pickDecade } from "../src/lib/decade";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("연대 목록: 연도에서 최신 연대부터 중복 없이, 처음 보일 탭은 주소 값이 맞으면 그것 아니면 최신 연대", () => {
  const ds = decadesOf(["1985", "2012", "2020", "1993", "2015"]);
  assert.deepEqual(ds, ["2020s", "2010s", "1990s", "1980s"]);
  assert.equal(pickDecade(ds, "1990s"), "1990s");
  assert.equal(pickDecade(ds, "1970s"), "2020s"); // 없는 연대
  assert.equal(pickDecade(ds, undefined), "2020s");
  assert.equal(pickDecade(ds, "<script>"), "2020s");
  assert.equal(pickDecade([], "1990s"), "");
});

test("교회연혁 화면: 주소의 decade로 처음 탭을 정하고, 선택한 연대만 보이는 탭 컴포넌트로 그린다", () => {
  const page = read("../app/about/history/page.tsx");
  assert.match(page, /searchParams/);
  assert.match(page, /pickDecade\(/);
  assert.match(page, /<DecadeTabs/);
  assert.doesNotMatch(page, /href=\{`#d-/); // 옛 위치 이동 링크는 없다
  const tabs = read("../components/site/decade-tabs.tsx");
  assert.match(tabs, /^"use client"/);
  assert.match(tabs, /role="tablist"/);
  assert.match(tabs, /role="tab"/);
  assert.match(tabs, /role="tabpanel"/);
  assert.match(tabs, /hidden=\{/);
  assert.match(tabs, /history\.replaceState/);
  assert.match(tabs, /\?decade=/);
  assert.match(tabs, /preventDefault/);
});

test("연대 탭 CSS: 왼쪽 끝에서 20px, 선택 탭은 대표 색, 연혁 본문은 폭에 따라 왼쪽 여백(넓을 때 약 18%, 최대 210px, 휴대폰 0)", () => {
  const css = read("../app/globals.css");
  assert.match(css, /\.decades \{[^}]*padding-left: 20px/);
  assert.match(css, /\.decades a\[aria-selected="true"\] \{[^}]*background: var\(--primary\)/);
  assert.match(css, /\.decade-panel \{[^}]*padding-left: min\(18%, 210px\)/);
  assert.match(css, /@media \(max-width: 1000px\) \{[^}]*\.decade-panel \{[^}]*padding-left: 8%/);
  assert.match(css, /@media \(max-width: 700px\) \{[^}]*\.decade-panel \{[^}]*padding-left: 0/);
});
