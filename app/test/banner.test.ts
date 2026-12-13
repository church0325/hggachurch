import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { visibleMenus } from "../src/church";
import { allDefs, defsOfPage, getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";
import { bannerEnglish } from "../src/lib/banner";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("대메뉴마다 색 띠 사진 항목이 하나씩 있고, 그 묶음의 모든 화면 패널에 나온다", () => {
  for (const m of visibleMenus()) {
    const key = `setting:banner:${m.id}`;
    const def = getDef(key);
    assert.ok(def, key);
    assert.deepEqual(def.fields.map((f) => [f.name, f.type]), [["en", "text"], ["image", "image"]]);
    for (const href of [m.href, ...(m.children ?? []).map((c) => c.href)]) {
      assert.equal(defsOfPage(href).filter((d) => d.key === key).length, 1, `${href} → ${key}`);
    }
  }
  assert.ok(!defsOfPage("/").some((d) => d.key.startsWith("setting:banner:")), "홈에는 없다");
  assert.ok(allDefs().length > 0);
});

test("사진은 올린 사진 경로만 받고, 지우면 빈 값으로 저장된다", () => {
  const def = getDef(`setting:banner:${visibleMenus()[0].id}`)!;
  assert.ok(validateContent(def, { image: "/media/site/abc.webp" }).ok);
  const none = validateContent(def, { image: "" });
  assert.ok(none.ok && !("image" in (none.value as object)));
  assert.ok(!validateContent(def, { image: "https://example.com/a.jpg" }).ok);
});

test("색 띠에는 대메뉴 이름이 가운데에, 탭도 가운데에 놓인다", () => {
  const src = read("../components/site/page-template.tsx");
  assert.match(src, /group\?\.label \?\? title/);
  assert.match(src, /banner:\$\{group\.id\}/);
  const css = read("../app/globals.css");
  assert.match(css, /\.banner \{[^}]*text-align: center/);
  assert.match(css, /\.tabs \{[^}]*justify-content: center/);
});

test("글 제목은 본문으로 옮기고, 게시판·안내 페이지에도 브라우저 탭 제목이 있다", () => {
  assert.match(read("../app/[board]/[id]/page.tsx"), /<PageShell title=\{post\.title\} heading=\{post\.title\}/);
  for (const p of ["../app/[board]/page.tsx", "../app/p/[...slug]/page.tsx", "../app/[board]/[id]/page.tsx"]) assert.match(read(p), /generateMetadata/, p);
});

test("대메뉴 영문 이름: 기본값이 있고, 입력하면 바뀌며, 패널에 채워 보인다", () => {
  assert.deepEqual(["about", "worship", "fellowship", "mission", "community"].map((id) => bannerEnglish(id)), [
    "Who We Are", "Join Worship", "Life Together", "Serve & Share", "News & Notes",
  ]);
  assert.equal(bannerEnglish("about", "Our Story"), "Our Story");
  assert.equal(bannerEnglish("about", "  "), "Who We Are");
  assert.equal(bannerEnglish("youth-only"), undefined);
  for (const m of visibleMenus()) assert.equal(getDef(`setting:banner:${m.id}`)!.fallback?.en, bannerEnglish(m.id));
});

test("색 띠: 한글 제목은 2배·넓은 자간, 영문은 직접 담은 Cormorant Garamond 대문자", () => {
  const src = read("../components/site/page-template.tsx");
  assert.match(src, /className="banner-en" lang="en"/);
  const css = read("../app/globals.css");
  assert.match(css, /@font-face \{[^}]*Cormorant Garamond[^}]*\/fonts\/cormorant\//);
  assert.match(css, /\.banner \.banner-title \{[^}]*font-size: clamp\(1\.6rem, 7vw, 3\.2rem\)[^}]*letter-spacing: \.3em/);
  assert.match(css, /\.banner-en \{[^}]*"Cormorant Garamond"[^}]*text-transform: uppercase/);
  assert.ok(readFileSync(new URL("../public/fonts/cormorant/cormorant-garamond-latin-500-normal.woff2", import.meta.url)).subarray(0, 4).toString() === "wOF2");
});
