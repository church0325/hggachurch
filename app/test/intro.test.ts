import assert from "node:assert/strict";
import { test } from "node:test";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";
import { INTRO_DEFAULT_ITEMS, INTRO_DEFAULT_VERSE, resolveIntro } from "../src/lib/intro";
import { memoryStore } from "./helpers-store";
import { publishDrafts, readPublished, saveDraft } from "../src/content/store";

test("교회소개: 저장한 적 없으면 기본 6개 카드와 성구", () => {
  const r = resolveIntro(undefined);
  assert.equal(r.items.length, 6);
  assert.equal(r.items[0].title, "교회의 설립 및 교단");
  assert.ok(r.items[0].lines.length >= 3);
  assert.equal(r.verse, INTRO_DEFAULT_VERSE);
});

test("교회소개: 저장값이 기본을 대체하고, 제목 없는 카드·빈 성구는 숨김", () => {
  const r = resolveIntro({ items: [{ title: "A", body: "한 줄\n\n둘째" }, { title: " ", body: "x" }], verse: "", verseRef: "요 3:16" });
  assert.deepEqual(r.items, [{ title: "A", lines: ["한 줄", "둘째"] }]);
  assert.equal(r.verse, "");
  assert.equal(resolveIntro({ items: [] }).items.length, 0);
});

test("교회소개: 편집 항목 등록·검증·저장·게시", async () => {
  const def = getDef("setting:intro")!;
  assert.ok(def);
  assert.equal(def.pagePath, "/about/intro");
  assert.equal((def.fallback as { items: unknown[] }).items.length, INTRO_DEFAULT_ITEMS.length);
  assert.ok(validateContent(def, def.fallback as never).ok); // 기본값 그대로도 저장 가능
  assert.ok(!validateContent(def, { items: [{ body: "제목 없음" }] }).ok);
  const db = memoryStore();
  const value = { items: [{ title: "새 카드", body: "본문" }], verse: "성구", verseRef: "출처" };
  const s = await saveDraft(db, def.key, value, 0, "u1");
  assert.ok(s.ok);
  assert.ok((await publishDrafts(db, "/about/intro", "u1")).ok);
  assert.deepEqual((await readPublished(db, def)) as never, value as never);
});
