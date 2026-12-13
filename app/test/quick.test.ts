import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ICONS, quickIcon } from "../src/lib/quick-icon";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("아이콘은 카드 제목으로 먼저 고르고, 제목으로 모르면 주소로 고른다", () => {
  const cases: [string, string, string][] = [
    ["해외선교", "/about", "globe"], ["예배안내", "/news", "church"], ["공동체", "/gallery", "users"], ["오시는 길", "/bulletin", "map-pin"],
    ["교회소개", "/x", "info"], ["교회연혁", "/x", "history"], ["이번 주 주보", "/x", "file-text"], ["교회소식", "/x", "newspaper"],
    ["갤러리", "/x", "images"], ["온라인 헌금", "/x", "hand-heart"], ["셔틀버스", "/x", "bus"],
    ["함께해요", "/mission/abroad", "globe"], ["함께해요", "/fellowship/kids", "users"], ["함께해요", "/about/location", "map-pin"], ["함께해요", "https://example.com", "arrow-right"],
  ];
  for (const [label, href, icon] of cases) assert.equal(quickIcon(label, href), icon, `${label} ${href}`);
  for (const [, , icon] of cases) assert.ok(ICONS[icon as keyof typeof ICONS], icon);
});

test("카드: 제목은 가운데, 아이콘은 제목 글자 크기, 뚜렷한 테두리와 흰 글자, 올리면 물결", () => {
  const src = read("../components/site/quick-links.tsx");
  assert.match(src, /quickIcon\(q\.label, q\.href\)/);
  assert.match(src, /aria-hidden="true"/);
  assert.doesNotMatch(src, /complementOf/);
  const css = read("../app/globals.css");
  const card = /\.quick-item \{[^}]*\}/.exec(css)![0];
  assert.match(card, /align-items: center; justify-content: center/);
  assert.match(card, /color: #fdfaf3/);
  assert.match(card, /border: 2px solid/);
  assert.match(css, /\.quick-item svg \{[^}]*width: 1em; height: 1em/);
  assert.match(css, /\.quick-item:hover::before[^{]*\{[^}]*animation: quick-ripple/);
  assert.match(css, /@keyframes quick-ripple \{ from \{ width: 0/);
});
