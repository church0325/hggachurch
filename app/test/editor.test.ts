import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_UPLOAD, siteKey, sniffImage } from "../src/content/image";
import { parseInline, parseRich } from "../src/content/rich";
import { getDef } from "../src/content/registry";
import { referencedKeys } from "../src/content/sweep";
import { validateContent } from "../src/content/validate";

test("서식 글: 문단·줄 바꿈·굵게·링크", () => {
  const p = parseRich("첫 줄\n둘째 줄\n\n**굵게**와 [교회](https://example.org) 링크");
  assert.equal(p.length, 2);
  assert.deepEqual(p[0], [{ t: "text", v: "첫 줄" }, { t: "br" }, { t: "text", v: "둘째 줄" }]);
  assert.deepEqual(p[1], [{ t: "b", v: "굵게" }, { t: "text", v: "와 " }, { t: "a", v: "교회", href: "https://example.org" }, { t: "text", v: " 링크" }]);
  assert.deepEqual(parseRich(undefined), []);
  assert.deepEqual(parseRich("  \n\n  "), []);
});

test("서식 글: 위험한 주소는 링크가 되지 않고 HTML은 글자로만 남는다", () => {
  for (const href of ["javascript:alert(1)", "data:text/html,x", "//evil.example", "vbscript:x"]) {
    const parts = parseInline(`[누르세요](${href})`);
    assert.ok(parts.every((x) => x.t === "text"), `링크가 되면 안 됨: ${href}`);
    assert.equal(parts.map((x) => (x as { v: string }).v).join(""), `[누르세요](${href})`, "글자는 그대로 보인다");
  }
  assert.deepEqual(parseInline("<script>alert(1)</script>"), [{ t: "text", v: "<script>alert(1)</script>" }]);
  assert.deepEqual(parseInline("[전화](tel:033-000-0000) [내부](/about)").filter((x) => x.t === "a").length, 2);
});

test("검증: 서식 글의 링크 주소 제한", () => {
  const def = getDef("setting:greeting")!;
  const bad = validateContent(def, { body: "[클릭](javascript:alert(1))" });
  assert.ok(!bad.ok && /링크 주소/.test(bad.errors.body));
  assert.ok(validateContent(def, { body: "**좋음** [교회](https://example.org)" }).ok);
});

test("검증: 줄 목록(rows) — 빈 줄 버림, 중첩 오류 키, 줄 수 상한", () => {
  const def = getDef("setting:vision")!;
  const ok = validateContent(def, { title: "비전", items: [{ title: "예배", body: "설명" }, { title: "", body: "" }, { title: "양육" }] });
  assert.ok(ok.ok);
  assert.deepEqual((ok.ok && (ok.value as any).items), [{ title: "예배", body: "설명" }, { title: "양육" }]);
  const bad = validateContent(def, { items: [{ title: "가" }, { body: "이름 없음" }] });
  assert.ok(!bad.ok && bad.errors["items.1.title"]);
  const many = validateContent(def, { items: Array.from({ length: 9 }, (_, i) => ({ title: `t${i}` })) });
  assert.ok(!many.ok && /8줄/.test(many.errors.items));
  assert.ok(!validateContent(def, { items: "문자열" }).ok);
});

test("검증: 목록 줄의 사진 주소", () => {
  const def = getDef("list:staff")!;
  assert.ok(validateContent(def, [{ name: "가", photo: "/media/site/abc123.webp" }]).ok);
  const bad = validateContent(def, [{ name: "가", photo: "https://evil/x.png" }]);
  assert.ok(!bad.ok && bad.errors["0.photo"]);
});

test("사진 종류는 파일 내용(앞부분 바이트)으로 판단한다", () => {
  const webp = Uint8Array.from([...Buffer.from("RIFF"), 1, 2, 3, 4, ...Buffer.from("WEBPVP8 ")]);
  const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
  assert.equal(sniffImage(webp)?.ext, "webp");
  assert.equal(sniffImage(jpg)?.ext, "jpg");
  assert.equal(sniffImage(png)?.ext, "png");
  for (const evil of ["<svg onload=alert(1)>", "<?php echo 1;", "GIF89a....", "%PDF-1.7 ......", ""]) assert.equal(sniffImage(Buffer.from(evil)), null, evil);
  assert.ok(MAX_UPLOAD >= 1024 * 1024);
  assert.match(siteKey("a".repeat(64), "webp"), /^site\/a{32}\.webp$/);
});

test("정리 대상 판단: 저장본·초안·이전 버전이 가리키는 사진은 남긴다", () => {
  const keys = referencedKeys([
    { photo: "/media/site/aaa.webp", items: [{ image: "/media/site/bbb.jpg" }] },
    [{ photo: "/media/site/ccc.png" }],
    "본문 안의 /media/site/ddd.webp 와 /media/posts/x/1.webp",
    null,
  ]);
  assert.deepEqual([...keys].sort(), ["site/aaa.webp", "site/bbb.jpg", "site/ccc.png", "site/ddd.webp"]);
});

import { allDefs, defsOfPage } from "../src/content/registry";
import { contentKeyOf } from "../src/content/types";

test("검증: 연혁(줄 안의 줄, 글줄 배열, 연도 형식)", () => {
  const def = getDef("list:history")!;
  const ok = validateContent(def, [{ year: "2020", entries: [{ date: "3. 1", lines: ["가", "", "나 "] }, { date: "", lines: [] }] }]);
  assert.ok(ok.ok);
  assert.deepEqual((ok.ok && ok.value), [{ year: "2020", entries: [{ date: "3. 1", lines: ["가", "나"] }] }]);
  const bad = validateContent(def, [{ year: "20", entries: [{ date: "1", lines: [] }] }, { year: "2021", entries: [{ lines: ["x".repeat(201)] }] }]);
  assert.ok(!bad.ok && bad.errors["0.year"] && bad.errors["0.entries.0.lines"] && bad.errors["1.entries.0.lines"]);
});

test("검증: 지도 주소는 구글 지도 퍼가기 주소만", () => {
  const def = getDef("setting:location")!;
  assert.ok(validateContent(def, { mapEmbed: "https://www.google.com/maps/embed?pb=abc" }).ok);
  for (const u of ["https://evil.example/maps/embed?x", "http://www.google.com/maps/embed?x", "javascript:1"]) assert.ok(!validateContent(def, { mapEmbed: u }).ok, u);
});

test("검증: 표(머리글·줄·칸 수, 빈 줄 버림, 모자란 칸 채움) — 차량 운행표", () => {
  const def = getDef("setting:shuttle")!;
  const one = (table: unknown) => validateContent(def, { cars: [{ name: "1호차", table }] });
  const ok = one({ head: ["지역", "선교사"], rows: [["가", "나"], ["", ""], ["다"]] });
  assert.ok(ok.ok);
  assert.deepEqual((ok.ok && (ok.value as any).cars[0].table), { head: ["지역", "선교사"], rows: [["가", "나"], ["다", ""]] });
  assert.ok(!one({ head: ["", "b"], rows: [] }).ok, "빈 제목 칸");
  assert.ok(!one({ head: ["a"], rows: [["1", "2"]] }).ok, "칸이 머리글보다 많음");
  assert.ok(!one("x").ok);
});

test("안내 페이지에는 표 칸이 없다(저장 때 버려진다)", () => {
  const def = getDef("setting:page:mission/abroad")!;
  assert.ok(!def.fields.some((f) => f.name === "table"));
  const r = validateContent(def, { title: "선교", table: { head: ["a"], rows: [["1"]] } });
  assert.ok(r.ok && !("table" in (r.value as object)));
});

test("안내 페이지(/p/…)는 이름마다 같은 항목, 이상한 이름은 거절", () => {
  assert.equal(getDef("setting:page:fellowship/kids")?.pagePath, "/fellowship/kids");
  assert.deepEqual(defsOfPage("/p/mission/abroad").map((d) => d.key), ["setting:page:mission/abroad", "setting:banner:mission"]);
  for (const k of ["setting:page:../x", "setting:page:A", "setting:page:a/b/c/d", "setting:page:"]) assert.equal(getDef(k), undefined, k);
  assert.deepEqual(defsOfPage("/p/../x"), []);
});

test("등록된 모든 항목: 키 일치, 화면 경로, 항목 이름 중복 없음", () => {
  for (const d of allDefs()) {
    assert.equal(d.key, contentKeyOf(d.storage));
    assert.ok(d.pagePath.startsWith("/"));
    const names = d.fields.map((f) => f.name);
    assert.equal(new Set(names).size, names.length, d.key);
  }
  assert.deepEqual(defsOfPage("/worship").map((d) => d.key), ["setting:worship", "list:worship", "list:ministries", "setting:banner:worship"]);
  assert.ok(defsOfPage("/").some((d) => d.key === "setting:home-greeting"));
  assert.ok(!defsOfPage("/").some((d) => d.key === "setting:greeting"), "교회소개 인사말은 홈 패널에 나오지 않는다");
  assert.ok(!defsOfPage("/about").some((d) => d.key === "setting:home-greeting"), "홈 인사말은 교회소개 패널에 나오지 않는다");
});

test("기본 설정 검증: 이름 필수, 메뉴 토글, 로고는 올린 사진 경로만", () => {
  const site = getDef("setting:site")!;
  assert.ok(!validateContent(site, { name: "" }).ok);
  assert.ok(validateContent(site, { name: "새교회", logo: "/media/site/abc.webp" }).ok);
  assert.ok(!validateContent(site, { name: "새교회", logo: "https://evil.example/x.png" }).ok);
  const menus = getDef("setting:menus")!;
  const toggles = menus.fields.filter((f) => f.type === "toggle");
  assert.ok(toggles.length >= 3 && toggles.every((f) => f.name.startsWith("hide_")));
  assert.deepEqual(menus.fields.filter((f) => f.type !== "toggle").map((f) => f.name), ["gov_presbytery_url", "gov_assembly_url"], "토글 외에는 노회·총회 주소 두 칸");
  assert.ok(validateContent(menus, { gov_presbytery_url: "https://p.example.org/" }).ok);
  assert.ok(!validateContent(menus, { gov_presbytery_url: "http://p.example.org/" }).ok, "https 만");
  assert.ok(!validateContent(menus, { gov_presbytery_url: "javascript:alert(1)" }).ok);
  const r = validateContent(menus, { hide_about: true, bogus: true });
  assert.ok(r.ok && !("bogus" in (r.value as object)) && (r.value as any).hide_about === true, "선언에 없는 키는 버려진다");
});

test("바로가기 카드: 안전한 주소만 받고, 설정값이 기본으로 채워진다", async () => {
  const { getDef } = await import("../src/content/registry");
  const { validateContent } = await import("../src/content/validate");
  const def = getDef("setting:quicklinks")!;
  const items = (def.fallback as { items: { label: string; href: string }[] }).items;
  assert.ok(items.length > 0);
  assert.ok(validateContent(def, def.fallback).ok);
  const ok = (href: string) => validateContent(def, { items: [{ label: "카드", href }] }).ok;
  for (const h of ["/", "/news", "/p/mission/domestic", "https://example.org/a?b=1"]) assert.ok(ok(h), h);
  for (const h of ["//evil.example", "/\\evil.example", "javascript:alert(1)", "http://example.org", "news", "/a b", ""]) assert.ok(!ok(h), h);
});

test("홈 편집 패널: 홈에 보이는 글 섹션이 빠짐없이, 화면 순서대로 있다", async () => {
  const { defsOfPage } = await import("../src/content/registry");
  assert.deepEqual(defsOfPage("/").map((d) => d.key), ["setting:hero", "setting:quicklinks", "setting:home-poster", "setting:home-greeting", "setting:vision"]);
  // 홈 화면 코드의 data-edit 표시와 패널 항목이 어긋나지 않는다
  const { readFileSync } = await import("node:fs");
  const src = ["../app/page.tsx", "../components/site/hero.tsx", "../components/site/quick-links.tsx", "../components/site/home-poster.tsx"].map((f) => readFileSync(new URL(f, import.meta.url), "utf8")).join("\n");
  const marked = [...new Set([...src.matchAll(/data-edit="([^"]+)"/g)].map((m) => m[1]))].sort(); // 같은 항목이 "비었을 때 자리"와 "채워졌을 때"에 두 번 나올 수 있다
  assert.deepEqual(marked, defsOfPage("/").map((d) => d.key).sort());
});

test("인사말: 글 없이 본문 사진만으로도 저장된다", () => {
  const def = getDef("setting:greeting")!;
  const r = validateContent(def, { title: "인사말", bodyImage: "/media/site/greeting-body.webp", bodyImageAlt: "손글씨 인사말" });
  assert.ok(r.ok);
  assert.ok(!validateContent(def, { bodyImage: "https://evil.example/a.png" }).ok);
});
