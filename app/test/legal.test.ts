import assert from "node:assert/strict";
import { test } from "node:test";
import { fill, parseLegal, PRIVACY_TEMPLATE, TERMS_TEMPLATE } from "../src/legal";

test("치환: 교회 이름·연락처, 없는 값은 -", () => {
  const t = fill("{name} / {phone} / {address}", { name: "샘플교회" });
  assert.equal(t, "샘플교회 / - / -");
});
test("문안 파싱: 제목·목록·문단", () => {
  const b = parseLegal("## 제목\n\n본문 첫 줄\n둘째 줄\n\n- 가\n- 나");
  assert.deepEqual(b, [{ type: "h", text: "제목" }, { type: "p", text: "본문 첫 줄 둘째 줄" }, { type: "ul", items: ["가", "나"] }]);
});
test("기본 문안에 치환되지 않은 자리표시가 남지 않음", () => {
  for (const tpl of [PRIVACY_TEMPLATE, TERMS_TEMPLATE]) assert.equal(/\{[a-z]+\}/.test(fill(tpl, { name: "A", phone: "1", address: "B" })), false);
});
