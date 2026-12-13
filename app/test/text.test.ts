import assert from "node:assert/strict";
import { test } from "node:test";
import { decadeOf, paragraphs, safeMapEmbed } from "../src/text";

test("문단 나누기: 빈 줄 기준, 공백 정리", () => {
  assert.deepEqual(paragraphs("가\n\n 나 \n\n\n다"), ["가", "나", "다"]);
  assert.deepEqual(paragraphs(undefined), []);
});
test("연대 라벨", () => {
  assert.equal(decadeOf("1939"), "1930s");
  assert.equal(decadeOf("2020"), "2020s");
  assert.equal(decadeOf("미상"), "기타");
});
test("지도 임베드는 구글 공식 주소만", () => {
  assert.equal(safeMapEmbed("https://www.google.com/maps/embed?pb=abc"), "https://www.google.com/maps/embed?pb=abc");
  for (const bad of ["javascript:alert(1)", "https://evil.example/maps/embed?x", "http://www.google.com/maps/embed?x", "https://www.google.com.evil.example/maps/embed?x", undefined]) assert.equal(safeMapEmbed(bad), null, String(bad));
});
