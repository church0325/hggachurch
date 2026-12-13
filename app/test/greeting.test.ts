import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("인사말에 성구(verse) 입력 칸이 제목 바로 뒤에 있고, 비워도 저장된다", () => {
  const def = getDef("setting:greeting")!;
  const names = def.fields.map((f) => f.name);
  assert.equal(names[names.indexOf("title") + 1], "verse");
  const ok = validateContent(def, { title: "제목", verse: "  시편 23:3  " });
  assert.ok(ok.ok && (ok.value as { verse: string }).verse === "시편 23:3");
  assert.ok(validateContent(def, { title: "제목" }).ok);
  assert.equal(validateContent(def, { verse: "가".repeat(41) }).ok, false);
});

test("인사말 화면: 쪽 제목·큰 사진 2단·성구·가로선·오른쪽 서명", () => {
  const src = read("../app/about/page.tsx");
  assert.match(src, /greet-heading/);
  assert.match(src, /\$\{g\.role\} 인사말|`\$\{role\} 인사말`/);
  assert.match(src, /data-edit-field="verse"/);
  assert.match(src, /className="greet-sign"/);
  assert.doesNotMatch(src, /Avatar/); // 120px 원형 아바타 대신 큰 사진
  assert.match(src, /greet-photo/);
});

test("인사말 CSS: 사진 칸 30%·열 간격·사진 없을 때도 본문이 넓은 칸, 휴대폰은 1단", () => {
  const css = read("../app/globals.css");
  assert.match(css, /\.greet-page \{[^}]*grid-template-columns: minmax\(0, 30%\) minmax\(0, 1fr\)/);
  assert.match(css, /\.greet-page\.no-photo \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /@media \(max-width: 700px\) \{[^}]*\.greet-page \{[^}]*grid-template-columns: minmax\(0, 1fr\)/);
  assert.match(css, /\.greet-sign \{[^}]*text-align: right[^}]*font-family: var\(--font\)[^}]*font-weight: 700/); // 서명은 굵은 고딕
});

import { fitFontSize } from "../src/lib/fit-line";

test("한 줄 맞춤: 넘칠 때만 글자를 줄이고, 최소 크기 밑으로는 내려가지 않는다", () => {
  assert.equal(fitFontSize(30, 800, 700, 16), null); // 이미 한 줄에 들어감
  assert.equal(fitFontSize(30, 800, 800, 16), null);
  const s = fitFontSize(30, 600, 800, 16)!; // 800px 글이 600px 칸에 → 약 22.5px
  assert.ok(s <= 22.5 && s > 22, String(s));
  assert.equal(fitFontSize(30, 200, 800, 16), 16); // 너무 길면 최소 크기(넘치면 …로 줄임)
  assert.equal(fitFontSize(30, 0, 800, 16), null); // 칸 폭을 모를 때는 건드리지 않음
});

test("인사말 제목은 한 줄 맞춤 컴포넌트로 그리고, CSS는 줄바꿈 없이 …로 줄인다", () => {
  assert.match(read("../app/about/page.tsx"), /<FitLine[^>]*className="greet-title"/);
  const css = read("../app/globals.css");
  assert.match(css, /\.fit-line \{[^}]*white-space: nowrap[^}]*overflow: hidden[^}]*text-overflow: ellipsis/);
  const src = read("../components/site/fit-line.tsx");
  assert.match(src, /^"use client"/);
  assert.match(src, /fitFontSize/);
});

test("서브 메뉴(탭)는 스크롤해도 머리글 바로 밑에 붙어 있다", () => {
  const css = read("../app/globals.css");
  assert.match(css, /\.tabs \{[^}]*position: sticky[^}]*top: calc\(var\(--eu-bar-h, 0px\) \+ var\(--header-h, 76px\)\)/);
  assert.match(css, /\.tabs \{[^}]*z-index: 19/); // 머리글(20)보다 아래, 본문보다 위
  assert.match(css, /\.tabs \{[^}]*background: var\(--bg\)/);
  const hdr = read("../components/site/header-height.tsx");
  assert.match(hdr, /--header-h/);
  assert.match(hdr, /ResizeObserver/);
  assert.match(read("../components/site/site-header.tsx"), /<HeaderHeight \/>/);
});

import { defaultGreeting } from "../src/lib/greeting-default";

test("기본 인사말: 교회 이름이 들어간 고정 문구이고, 글·사진이 모두 비면 이것이 보인다", () => {
  const d = defaultGreeting("가상교회");
  assert.ok(d.title.includes("가상교회"));
  assert.ok(d.body.split("\n\n").length >= 3 && d.body.length < 3000);
  const page = read("../app/about/page.tsx");
  assert.match(page, /defaultGreeting\(/);
  assert.match(page, /greet-body-img only|greet-only-img/); // 글 없이 사진만이면 사진이 본문 영역 전체
});

test("기본 인사말은 편집 패널에 미리 채워져 있어 각 교회가 고쳐 쓴다(저장한 적 없을 때만)", () => {
  const def = getDef("setting:greeting")!;
  assert.ok(def.fallback && typeof def.fallback.title === "string" && typeof def.fallback.body === "string");
  assert.ok(validateContent(def, def.fallback).ok); // 그대로 저장해도 입력 규칙에 맞는다
});

test("글 없이 사진만 있으면 기본 인사말을 끼워 넣지 않는다", () => {
  const page = read("../app/about/page.tsx");
  assert.match(page, /g\?\.bodyImage/);
  assert.match(read("../app/globals.css"), /\.greet-only-img \{[^}]*width: 100%/);
});

import { signOf } from "../src/lib/greeting-sign";

test("서명: 입력한 글이 우선, 없으면 직분+이름, 글 없이 이미지만이면 이미지만", () => {
  assert.deepEqual(signOf({ signText: " 이종문 목사 ", role: "담임목사", name: "홍길동" }), { text: "이종문 목사", image: undefined });
  assert.deepEqual(signOf({ role: "담임목사", name: "홍길동" }), { text: "담임목사 홍길동", image: undefined });
  assert.deepEqual(signOf({ name: "이종문 목사" }), { text: "이종문 목사", image: undefined });
  assert.deepEqual(signOf({ signImage: "/media/site/a.webp", role: "담임목사", name: "홍길동" }), { text: "", image: "/media/site/a.webp" }); // 이미지만
  assert.deepEqual(signOf({ signText: "이종문 목사", signImage: "/media/site/a.webp" }), { text: "이종문 목사", image: "/media/site/a.webp" }); // 둘 다
  assert.deepEqual(signOf({}), { text: "", image: undefined });
});

test("서명 입력 칸(글·이미지)이 본문 사진 다음에 있고, 인사말 화면·홈에 쓰인다", () => {
  const def = getDef("setting:greeting")!;
  const names = def.fields.map((f) => f.name);
  assert.equal(names[names.indexOf("bodyImageAlt") + 1], "signText");
  assert.equal(names[names.indexOf("bodyImageAlt") + 2], "signImage");
  assert.equal(def.fields.find((f) => f.name === "signImage")?.type, "image");
  assert.ok(validateContent(def, { signText: "이종문 목사", signImage: "/media/site/sign.webp" }).ok);
  assert.equal(validateContent(def, { signText: "가".repeat(61) }).ok, false);
  const page = read("../app/about/page.tsx");
  assert.match(page, /signOf\(/);
  assert.match(page, /data-edit-field="signText[ "]/);
  assert.match(page, /data-edit-field="signImage"/);
  assert.match(read("../app/page.tsx"), /signOf\(/);
  assert.match(read("../app/globals.css"), /\.greet-sign-img \{[^}]*margin-left: auto/);
});

test("인사말 모바일: 한 칸 격자는 minmax(0,1fr)(긴 제목이 칸을 밀지 않게), 본문 칸 min-width 0", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.greet-main \{ min-width: 0; \}/);
  assert.match(css, /@media \(max-width: 700px\) \{ \.greet-page \{ grid-template-columns: minmax\(0, 1fr\)/);
});
