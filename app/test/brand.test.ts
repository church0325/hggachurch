import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { denominationScale } from "../src/lib/brand";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";
import { church } from "../src/church";

test("교단명 크기: 교회명 폭에 맞춰 교회명보다 작게", () => {
  const k = denominationScale("대한예수교장로회", "새샘물교회");
  assert.ok(k > 0.55 && k <= 5 / 8, String(k)); // 8글자가 5글자 폭을 넘지 않는 크기
  assert.equal(denominationScale("기장", "가상중앙교회"), 0.7); // 짧아도 교회명보다 작게
  assert.equal(denominationScale("대한예수교장로회총회직영", "새교회"), 0.45); // 길어도 읽을 수 있는 크기는 지킨다
  assert.ok(denominationScale("대한 예수교 장로회", "새샘물교회") > denominationScale("대한가예수교가장로회", "새샘물교회")); // 띄어쓰기는 좁게 센다
});

test("저장한 적 없는 교회 기본 정보 패널은 설정 파일 값으로 채워지고, 그대로 저장할 수 있다", () => {
  const def = getDef("setting:site")!;
  assert.equal(def.fallback?.name, church.name);
  assert.equal(def.fallback?.phone, (church.contact?.phone ?? "").replace(/\D/g, "") || undefined, "전화는 숫자만(하이픈 뺌)");
  assert.ok(validateContent(def, { ...def.fallback, denomination: "가상교단" }).ok);
});

test("교회 기본 정보 입력 순서: 로고, 교단명, 교회 이름", () => {
  assert.deepEqual(getDef("setting:site")!.fields.slice(0, 3).map((f) => f.name), ["logo", "denomination", "name"]);
});

test("머리글은 숨긴 복사 글자를 두지 않는다(CSS가 빠져도 두 번 보이지 않게)", () => {
  const src = readFileSync(new URL("../components/site/site-header.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(src, /sr-only/);
  assert.match(src, /aria-label=\{denomination \?/);
});
