import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";
import { heroMedia } from "../src/lib/hero-media";

const seedUrl = new URL("../../seeds/_example/seed.json", import.meta.url);
const hero = () => JSON.parse(readFileSync(seedUrl, "utf8")).settings.hero;

test("예시 시드 히어로: 기본 배경 사진 2장(자동 슬라이드), 편집 패널 검증을 통과한다", () => {
  const h = hero();
  assert.equal(h.images.length, 2);
  assert.equal(heroMedia(h).kind, "slides");
  for (const i of h.images) {
    assert.match(i.image, /^\/media\/site\/hero-basic-0[1-2]\.webp$/);
    assert.ok(i.alt.length > 5, "사진 설명 필수");
    assert.ok(existsSync(new URL(`../../seeds/_example/images/${i.image.split("/").pop()}`, import.meta.url)), i.image);
  }
  // 편집 패널에서 그대로 저장해도 거절되지 않는다(경로·설명 규칙)
  assert.ok(!existsSync(new URL("../../seeds/_example/images/hero-basic-03.webp", import.meta.url)), "초상권 문제로 단체 사진은 쓰지 않는다");
  assert.ok(validateContent(getDef("setting:hero")!, h).ok);
});

test("시드 스크립트: 설정이 쓰는 /media/site/*.webp 를 R2 site/ 로 올린다", () => {
  const src = readFileSync(new URL("../scripts/seed.mjs", import.meta.url), "utf8");
  assert.match(src, /\\\/media\\\/site\\\//);
  assert.match(src, /`site\/\$\{name\}`/);
});
