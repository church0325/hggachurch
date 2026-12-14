import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOARD_IDS } from "../src/church";
import cfg from "../src/church.config.json";

/**
 * 교회 설정(src/church.config.json) 검증. 예전에는 복사 스크립트(use-church)가 하던 일이며,
 * 설정이 저장소에 들어 있으므로 이제 시험이 지킨다. 값이 아니라 "형식"만 검사한다(교회 이름 등은 자유).
 */
type Menu = { id: string; label: string; href: string; feature?: string; children?: { label: string; href: string }[] };
const c = cfg as unknown as { id: string; name: string; theme: Record<string, string>; menus: Menu[]; boards: string[]; features?: Record<string, boolean>; quickLinks?: { label: string; href: string; image?: string; feature?: string }[]; logo?: { src: string } };

test("필수 항목과 id 형식", () => {
  for (const k of ["id", "name", "theme", "menus", "boards"]) assert.ok(k in c, `필수 항목 ${k}`);
  assert.match(c.id, /^[a-z][a-z0-9-]{1,30}$/, "id는 영문 소문자로 시작, 영문 소문자·숫자·하이픈, 2~31자");
  assert.ok(c.name.trim().length > 0);
});

test("게시판: 알려진 것만, 중복 없이, 최대 5개", () => {
  assert.ok(c.boards.length <= 5);
  assert.equal(new Set(c.boards).size, c.boards.length);
  for (const b of c.boards) assert.ok(BOARD_IDS.includes(b), `알 수 없는 게시판 ${b}`);
});

test("테마 색상은 #RGB 또는 #RRGGBB, 글꼴은 sans/serif", () => {
  for (const k of ["primary", "accent", "background"]) assert.match(c.theme[k] ?? "", /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, k);
  if (c.theme.font) assert.ok(["sans", "serif"].includes(c.theme.font));
});

test("메뉴: 최대 7개, id 중복 없음, 주소는 /로 시작, 하위 메뉴 최대 8개, feature는 features에 선언", () => {
  assert.ok(c.menus.length <= 7, "대메뉴는 최대 7개");
  const ids = new Set<string>();
  for (const m of c.menus) {
    assert.ok(m.id && m.label && m.href.startsWith("/"), JSON.stringify(m));
    assert.ok(!ids.has(m.id), `메뉴 id 중복 ${m.id}`);
    ids.add(m.id);
    if (m.feature) assert.equal(typeof c.features?.[m.feature], "boolean", `메뉴 ${m.id}의 feature ${m.feature}`);
    assert.ok((m.children ?? []).length <= 8, `메뉴 ${m.id}의 하위 메뉴는 최대 8개`);
    for (const ch of m.children ?? []) assert.ok(ch.label && ch.href.startsWith("/"), JSON.stringify(ch));
  }
});

test("바로가기: 최대 6칸, 주소·이미지는 /로 시작, feature는 features에 선언", () => {
  const q = c.quickLinks ?? [];
  assert.ok(q.length <= 6);
  for (const l of q) {
    assert.ok(l.label && l.href.startsWith("/"), JSON.stringify(l));
    if (l.image) assert.ok(l.image.startsWith("/"));
    if (l.feature) assert.equal(typeof c.features?.[l.feature], "boolean", l.feature);
  }
  if (c.logo) assert.ok(c.logo.src.startsWith("/"));
});

test("features 값은 모두 true/false", () => {
  for (const [k, v] of Object.entries(c.features ?? {})) assert.equal(typeof v, "boolean", k);
});

test("게시판 목록은 앱 코드(BOARD_IDS)에 한 곳만 있다 — 스크립트에 복사본이 없다", () => {
  for (const f of ["secrets", "seed", "restore", "reset-pin"]) assert.ok(!/BOARD_IDS/.test(readFileSync(new URL(`../scripts/${f}.mjs`, import.meta.url), "utf8")), f);
});
