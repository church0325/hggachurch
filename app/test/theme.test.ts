import assert from "node:assert/strict";
import { test } from "node:test";
import { readableOn } from "../src/church";

test("배경이 밝으면 검정, 어두우면 흰 글자", () => {
  assert.equal(readableOn("#f2d57e"), "#000000");
  assert.equal(readableOn("#ffffff"), "#000000");
  assert.equal(readableOn("#2f5d8a"), "#ffffff");
  assert.equal(readableOn("#000"), "#ffffff");
  assert.equal(readableOn("#c98a2b"), "#000000"); // 황금색: 흰 글자는 대비 2.9, 검정은 7.2
});

/** 어떤 배경에서도 선택된 글자색의 대비가 WCAG AA(4.5) 이상인지 색 공간 전체를 표본 조사 */
test("글자색 선택은 모든 표본 색에서 대비 4.5 이상", () => {
  const lum = (hex: string) => { const n = hex.replace("#", ""); const [r, g, b] = [0, 2, 4].map((i) => { const v = parseInt(n.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  let worst = 99;
  for (let r = 0; r < 256; r += 17) for (let g = 0; g < 256; g += 17) for (let b = 0; b < 256; b += 17) {
    const bg = "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
    worst = Math.min(worst, ratio(bg, readableOn(bg)));
  }
  assert.ok(worst >= 4.5, `최악 대비 ${worst.toFixed(2)}`);
});

import { complementOf, readableOn as _ro } from "../src/church";
test("보색: 파랑은 주황 계열, 글자는 읽을 수 있는 색", () => {
  const c = complementOf("#2f5d8a");
  const [r, , b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  assert.ok(r > b, `주황 계열이어야 함: ${c}`);
  assert.match(c, /^#[0-9a-f]{6}$/);
  assert.match(_ro(c), /^#(000000|ffffff)$/);
  assert.match(complementOf("#888888"), /^#[0-9a-f]{6}$/); // 무채색도 오류 없이
});

import { foundedInfo } from "../src/lib/anniversary";
test("바닥글 설립·주년: 한국 날짜 기준, 잘못된 값은 표시 안 함", () => {
  const at = (s: string) => new Date(s);
  assert.equal(foundedInfo("1990-05-01", at("2026-04-30T14:59:00Z"))!.anniversary, 35); // 한국 4/30 23:59
  assert.equal(foundedInfo("1990-05-01", at("2026-04-30T15:00:00Z"))!.anniversary, 36); // 한국 5/1 0:00
  assert.equal(foundedInfo("1990", at("2026-12-03T00:00:00Z"))!.label, "1990년 설립");
  assert.equal(foundedInfo("2026-01-01", at("2026-06-01T00:00:00Z"))!.anniversary, null);
  for (const bad of [undefined, "", "90", "1990-13-01", "abcd"]) assert.equal(foundedInfo(bad), null, String(bad));
});
