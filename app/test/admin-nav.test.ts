import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { activeGroup, adminNav, isActive } from "../src/lib/admin-nav";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const titles = { news: "교회소식", gallery: "갤러리", story: "선교이야기" };
const nav = (push = true) => adminNav({ boards: ["news", "gallery", "story"], titles, push });

test("관리자 메뉴: 글 올리기·사이트 관리·페이지 고치기·내 계정 네 묶음(노회 서식을 켜면 다섯), 게시판마다 목록과 새 글", () => {
  const g = nav();
  assert.deepEqual(g.map((x) => x.label), ["글 올리기", "사이트 관리", "페이지 고치기", "내 계정"]);
  assert.deepEqual(g[0].items.map((i) => [i.label, i.href, i.add?.href]), [
    ["교회소식", "/admin/board/news", "/admin/board/news/edit"],
    ["갤러리", "/admin/board/gallery", "/admin/board/gallery/edit"],
    ["선교이야기", "/admin/board/story", "/admin/board/story/edit"],
  ]);
  assert.deepEqual(g[1].items.map((i) => i.href), ["/admin/settings", "/admin/push", "/admin/backup"]);
  assert.deepEqual(g[3].items.map((i) => i.href), ["/admin/change-pin"]);
  const on = adminNav({ boards: [], titles, push: false, presbytery: true });
  assert.deepEqual(on.map((x) => x.label), ["글 올리기", "노회 서식", "사이트 관리", "페이지 고치기", "내 계정"]);
  assert.deepEqual(on[1].items.map((i) => i.href), ["/admin/forms", "/admin/forms/bulk"]);
});

test("관리자 메뉴: 알림 기능이 꺼져 있으면 '알림 보내기'가 빠진다", () => {
  assert.ok(!nav(false)[1].items.some((i) => i.href === "/admin/push"));
});

test("관리자 메뉴: 지금 화면이 속한 묶음만 열린다(관리자 홈·방문자 화면은 모두 닫힘)", () => {
  const g = nav();
  assert.equal(activeGroup("/admin", g), null);
  assert.equal(activeGroup("/admin/board/news", g), "posts");
  assert.equal(activeGroup("/admin/board/gallery/edit", g), "posts"); // 글 쓰기 화면도 같은 묶음
  assert.equal(activeGroup("/admin/settings", g), "site");
  assert.equal(activeGroup("/admin/change-pin", g), "account");
  assert.equal(activeGroup("/", g), null);
  assert.ok(isActive("/admin/board/news/edit", "/admin/board/news"));
  assert.ok(!isActive("/admin/board/newsletter", "/admin/board/news"), "이름이 겹쳐도 다른 화면");
});

test("관리자 레이아웃: 로그인한 관리자에게만 왼쪽 메뉴를 붙이고, 로그인·첫 번호 변경 화면에는 붙이지 않는다", () => {
  const src = read("../app/admin/layout.tsx");
  assert.match(src, /getCurrentUser\(\)/);
  assert.match(src, /if \(!user \|\| user\.mustChangePin\) return children;/);
  assert.match(src, /<AdminSidebar groups=\{groups\}>/);
  assert.match(src, /action=\{logout\}/);
});

test("왼쪽 메뉴: 묶음은 접고 펼 수 있고 기본은 닫힘(지금 화면의 묶음만 열림), 현재 항목 표시, 좁은 화면에서는 위에 쌓인다", () => {
  const src = read("../components/admin/admin-sidebar.tsx");
  assert.match(src, /<details[^>]*open=\{open === g\.id\}/);
  assert.match(src, /aria-current=/);
  assert.match(src, /aria-label="관리자 메뉴"/);
  const css = read("../app/admin/admin.css");
  assert.match(css, /\.adm-shell \{[^}]*grid-template-columns: 252px/);
  assert.match(css, /@media \(max-width: 900px\) \{[^}]*\.adm-shell \{ display: block; \}/);
});

test("관리자 홈: 큰 타일 대신 묶음별 목록, 머리 단추는 그대로", () => {
  const src = read("../app/admin/page.tsx");
  assert.doesNotMatch(src, /adm-tiles/);
  assert.match(src, /<ul className="adm-list">/);
  for (const t of ["글 올리기", "사이트 관리", "페이지 글·사진 고치기", "+ 새 글", "글 목록"]) assert.ok(src.includes(t), t);
});
