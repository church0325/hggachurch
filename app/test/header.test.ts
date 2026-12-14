import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { GOV_LINKS } from "../src/lib/gov-links";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("컴퓨터 화면: 글자 크기 단추는 오른쪽 끝에 26px, 메뉴는 가운데", () => {
  const css = read("../app/globals.css");
  assert.match(css, /\.site-header \.text-size \{[^}]*position: absolute;[^}]*right: 30px/);
  assert.match(css, /\.site-header \.text-size button \{[^}]*width: 26px; height: 26px/);
  // 양옆 칸이 같아 메뉴가 가운데. 로고가 길면 겹치지 않고 밀리며, 오른쪽은 노회·총회·단추 자리(220px)를 남긴다
  assert.match(css, /\.site-header \.bar \{ display: grid; grid-template-columns: minmax\(max-content, 1fr\) auto minmax\(220px, 1fr\)/);
  assert.match(/@container header \(max-width: 1000px\) \{.*\}/.exec(css)![0], /\.site-header \.bar \{ display: flex/);
});

test("좁은 화면(모바일 ☰ 모드): 글자 크기 단추는 숨긴다", () => {
  const css = read("../app/globals.css");
  const narrow = /@container header \(max-width: 1000px\) \{.*\}/.exec(css)![0];
  assert.match(narrow, /\.site-header \.text-size, \.site-header \.hdr-logout, \.site-header \.hdr-links \{ display: none; \}/);
  assert.match(read("../components/site/text-size.tsx"), /var\(--ts, 1\)/);
});

test("로그인한 관리자에게만 글자 크기 단추 바로 앞에 로그아웃 아이콘이 보인다", () => {
  const h = read("../components/site/site-header.tsx");
  assert.match(h, /const admin = !!\(await getCurrentUserCached\(\)\)/);
  assert.match(h, /\{admin && \(\s*<form action=\{logout\} className="hdr-logout">[^]*aria-label="로그아웃"[^]*<\/form>\s*\)\}\s*<TextSize \/>/, "TextSize 바로 앞, 로그인했을 때만");
  const css = read("../app/globals.css");
  assert.match(css, /\.site-header \.hdr-logout \{[^}]*position: absolute; right: 92px/);
});

test("로그아웃하면 홈(메인 페이지)으로 보낸다", () => {
  const a = read("../app/admin/actions.ts");
  assert.match(a, /export async function logout\(\) \{\s*await endSession\(\);\s*redirect\("\/"\);/);
});

test("글자 크기 단추는 기본·크게 2개뿐이고 기본은 첫 번째, 예전에 저장된 3·4는 크게로 되돌린다", () => {
  const t = read("../components/site/text-size.tsx");
  assert.equal((t.match(/\{ v: "\d"/g) ?? []).length, 2);
  assert.match(read("../app/layout.tsx"), /data-text-size="1"/);
  assert.doesNotMatch(read("../app/globals.css"), /data-text-size="[34]"/);
  assert.match(read("../app/layout.tsx"), /\/\^\[12\]\$\/\.test\(s\)\?s:\/\^\[34\]\$\/\.test\(s\)\?"2":"1"/);
});

test("상단 바 오른쪽 노회·총회는 바깥 사이트를 새 창으로 연다(기본 주소 포함), ☰ 메뉴에도 같은 항목", async () => {
  const { GOV_LINKS, govLinks } = await import("../src/lib/gov-links");
  assert.deepEqual(GOV_LINKS.map((l) => [l.label, l.key, l.external]), [["노회", "presbytery", true], ["총회", "assembly", true]]);
  assert.deepEqual(govLinks({}).map((l) => [l.label, l.href]), [["노회", "https://남경기노회.kr"], ["총회", "https://gapck.org"]], "주소를 바꾸지 않으면 노회는 남경기노회, 총회는 gapck.org");
  assert.ok(new URL("https://남경기노회.kr").hostname.startsWith("xn--"), "한글 도메인은 브라우저가 알아서 변환한다");
  assert.ok(govLinks({}).every((l) => l.external), "둘 다 새 창");
  assert.deepEqual(govLinks({ presbytery: "https://p.example/", assembly: "https://a.example/" }).map((l) => [l.label, l.href]), [["노회", "https://p.example/"], ["총회", "https://a.example/"]]);
  const h = read("../components/site/site-header.tsx");
  assert.equal((h.match(/gov\.map/g) ?? []).length, 2, "PC 오른쪽 + ☰ 메뉴");
  assert.equal((h.match(/target: "_blank", rel: "noopener noreferrer"/g) ?? []).length, 2);
});

test("관리자 왼쪽 메뉴에 노회 서식 묶음은 없다", async () => {
  const { adminNav } = await import("../src/lib/admin-nav");
  assert.ok(!adminNav({ boards: [], titles: {}, push: false }).some((x) => x.id === "presbytery"));
});

test("상단 바 노회·총회: 마우스를 올리면 지연 없이 안내 말풍선이 뜬다", () => {
  const tips = Object.fromEntries(GOV_LINKS.map((l) => [l.label, l.tip]));
  assert.equal(tips["노회"], "노회 사이트로 이동합니다");
  assert.equal(tips["총회"], "대한예수교장로회총회로 이동합니다");
  assert.equal((readFileSync(new URL("../components/site/site-header.tsx", import.meta.url), "utf8").match(/data-tip=\{l\.tip\}/g) ?? []).length, 1);
  assert.match(read("../app/globals.css"), /a\[data-tip\]:hover::after[^}]*opacity: 1/, "지연 없는 CSS 말풍선");
});

test("상단 바: 위쪽 흰색 계열 그라데이션", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.site-header \{ background-image: linear-gradient\(to bottom, rgba\(255, 255, 255, \.34\) 0%/);
});
