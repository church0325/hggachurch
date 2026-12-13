import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";
import { describeChanges } from "../src/content/diff";

test("홈 대문 화면에 윗글 입력 칸이 큰 제목 앞에 있고, 비워도 저장된다", () => {
  const def = getDef("setting:hero")!;
  assert.deepEqual(def.fields.slice(0, 2).map((f) => f.name), ["eyebrow", "title"]);
  const r = validateContent(def, { eyebrow: "  새벽을 깨우는 교회  ", title: "제목" });
  assert.ok(r.ok && (r.value as { eyebrow: string }).eyebrow.includes("새벽"));
  assert.ok(validateContent(def, { title: "제목" }).ok);
});

test("히어로 윗줄은 교회 이름이 아니라 입력한 글만 보이고, 글자 크기는 2배", () => {
  const src = readFileSync(new URL("../components/site/hero.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /hero-eyebrow[^>]*>\{name\}/);
  assert.match(src, /content\?\.eyebrow &&/);
  assert.match(src, /data-edit-field="eyebrow"/);
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.hero-eyebrow \{[^}]*font-size: clamp\(1\.5rem, 5vw, 2rem\)/);
});

test("히어로 글자색: #rrggbb만 저장하고, 바뀐 항목에 보이며, 히어로에 적용된다", () => {
  const def = getDef("setting:hero")!;
  assert.equal(def.fields.find((f) => f.name === "textColor")?.type, "color");
  const ok = validateContent(def, { textColor: "#1A2B3C" });
  assert.ok(ok.ok && (ok.value as { textColor: string }).textColor === "#1a2b3c");
  const none = validateContent(def, { textColor: "" });
  assert.ok(none.ok && !("textColor" in (none.value as object)), "비우면 기본색");
  for (const bad of ["red", "#fff", "#12345g", "#123456;background:url(x)", 5]) assert.ok(!validateContent(def, { textColor: bad }).ok, String(bad));
  assert.equal(describeChanges(def, {}, { textColor: "#1a2b3c" })[0].after, "#1a2b3c");
  const src = readFileSync(new URL("../components/site/hero.tsx", import.meta.url), "utf8");
  assert.match(src, /color: content\?\.textColor/);
});
