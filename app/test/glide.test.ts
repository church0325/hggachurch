import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { DASH, dashSteps, glideRect } from "../src/lib/glide";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("밑줄 자리: 상자 안쪽 기준의 위치, 폭은 글자 폭(좌우 안쪽 여백 제외)", () => {
  const box = { left: 100, top: 50 };
  assert.deepEqual(glideRect({ left: 180, bottom: 90, width: 100 }, box, 14), { x: 94, y: 40, w: 72 });
  assert.deepEqual(glideRect({ left: 101, bottom: 91, width: 20 }, { left: 100, top: 50, clientLeft: 1, clientTop: 1 }, 14), { x: 14, y: 40, w: 0 });
});

test("대메뉴는 실선, 서브 메뉴는 점선 밑줄이 있고 서브 메뉴 바탕은 대표 색 30%", () => {
  const header = read("../components/site/site-header.tsx");
  assert.equal(header.match(/<i className="glide" aria-hidden="true" \/>/g)?.length, 2);
  assert.match(header, /<NavGlide \/>/);
  const css = read("../app/globals.css");
  assert.match(css, /\.dropdown \{[^}]*background: color-mix\(in srgb, var\(--primary\) 30%, transparent\)/);
  assert.match(css, /\.pc-nav > \.glide \{[^}]*background: currentColor/);
  assert.match(css, /\.dropdown > \.glide \{[^}]*linear-gradient/);
  // 나타날 때는 제자리에서(미끄러짐 없이) 튕기며 보이고, 보이는 동안의 이동만 느리게 따라간다
  assert.match(css, /\.glide \{[^}]*opacity: 0;[^}]*transition: opacity/);
  assert.match(css, /\.glide\[data-on\] \{[^}]*transition: transform \.45s[^}]*animation: glide-in/);
});

test("반투명 서브 메뉴 뒤는 흐리게: 머리글 흐림은 ::before에 둔다(머리글에 두면 안쪽 흐림이 먹지 않는다)", () => {
  const css = read("../app/globals.css");
  assert.doesNotMatch(/^\.site-header \{[^\n]*$/m.exec(css)![0], /backdrop-filter/);
  assert.match(css, /\.site-header::before \{[^}]*backdrop-filter: blur/);
  assert.match(css, /\.dropdown \{[^}]*backdrop-filter: blur/);
});

test("서브 메뉴 글자·밑줄은 대메뉴와 같은 색", () => {
  const css = read("../app/globals.css");
  assert.match(css, /\.dropdown \{[^}]*color: var\(--on-primary\)/);
  assert.match(css, /\.dropdown > \.glide \{[^}]*currentColor/);
});

test("서브 메뉴 상자: 처음엔 튕기듯 나타나고, 옆 대메뉴로 가면 이전 상자 자리에서 미끄러져 온다", () => {
  const css = read("../app/globals.css");
  assert.match(css, /\.dropdown \{[^}]*animation: drop-in/);
  assert.match(css, /\.dropdown\[data-slide\] \{ animation: drop-slide \.45s/);
  assert.match(css, /@keyframes drop-slide \{ from \{ translate: var\(--from\) 0/);
  const js = read("../components/site/nav-glide.tsx");
  assert.match(js, /--from/);
  assert.match(js, /data-slide/);
});

test("서브 점선: 가운데 한 칸에서 양쪽으로 한 칸씩, 글자 폭 끝까지 퍼진다", () => {
  assert.deepEqual(DASH, { dash: 6, period: 10 });
  assert.equal(dashSteps(6), 1);
  assert.equal(dashSteps(122), 6); // 가운데에서 61px: 3 + 6칸×10 = 63 ≥ 61
  assert.equal(dashSteps(126), 6);
  assert.equal(dashSteps(128), 7);
  const css = read("../app/globals.css");
  assert.match(css, /\.dropdown > \.glide\[data-on\] \{[^}]*animation: dash-spread[^}]*steps\(var\(--n\)\)/);
  assert.match(css, /@keyframes dash-spread \{ from \{ clip-path: inset\(0 calc\(50% - 3px\)\)/);
  assert.match(read("../components/site/nav-glide.tsx"), /dashSteps/);
});
