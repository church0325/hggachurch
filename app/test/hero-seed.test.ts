import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("시드 스크립트: 설정이 쓰는 /media/site/*.webp 를 Cloud Storage site/ 로 올린다", () => {
  const src = readFileSync(new URL("../src/lib/seed.ts", import.meta.url), "utf8");
  assert.match(src, /\\\/media\\\/site\\\//);
  assert.match(src, /`site\/\$\{name\}`/);
});
