import assert from "node:assert/strict";
import { test } from "node:test";
import { getDef } from "../src/content/registry";
import { OFFERING_DEFAULTS, accountLine, resolveOffering } from "../src/lib/offering";

test("저장한 적 없으면 기본 문구가 보이고 전화번호는 비어 있다", () => {
  const r = resolveOffering(undefined);
  assert.equal(r.heading, OFFERING_DEFAULTS.heading);
  assert.equal(r.depositText, OFFERING_DEFAULTS.depositText);
  assert.equal(r.contactRole, "사무간사");
  assert.equal(r.contactPhone, "");
  assert.equal(r.pillars.length, 4);
  assert.deepEqual(r.accounts, []);
});

test("값이 있으면 그 값, 일부러 비우면 빈 글(숨김)", () => {
  const r = resolveOffering({ heading: " 헌금 안내 ", verse: "", pillar2: "", contactPhone: " 033-000-0000 " });
  assert.equal(r.heading, "헌금 안내");
  assert.equal(r.verse, "");
  assert.equal(r.pillars[1], "");
  assert.equal(r.pillars[0], OFFERING_DEFAULTS.pillar1);
  assert.equal(r.contactPhone, "033-000-0000");
});

test("은행·번호가 빠진 계좌는 거른다, 복사 줄 모양", () => {
  const a = { bank: "가상은행", number: "000-00-000000", holder: "샘플교회" };
  assert.deepEqual(resolveOffering({ accounts: [a, { bank: "", number: "1", holder: "x" }] }).accounts, [a]);
  assert.equal(accountLine(a), "가상은행 000-00-000000 (샘플교회)");
  assert.equal(accountLine({ ...a, holder: "" }), "가상은행 000-00-000000");
});

test("편집 항목: 기본 문구가 패널에 채워지고 모든 칸이 선언돼 있다", () => {
  const d = getDef("setting:offering")!;
  assert.deepEqual(d.fallback, { ...OFFERING_DEFAULTS });
  const names = d.fields.map((f) => f.name);
  for (const n of ["accounts", "depositText", "contactPhone", "contactRole", "pillar1", "pillar4", "verse"]) assert.ok(names.includes(n), n);
});
