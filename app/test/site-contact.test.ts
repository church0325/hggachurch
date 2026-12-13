import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { allDefs, getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";
import { digitsOnly, formatPhone } from "../src/lib/phone";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("교회 기본 정보 칸 순서: … 한 줄 소개 → 우편번호 → 주소 → 대표 전화 → 팩스 → 이메일", () => {
  const names = getDef("setting:site")!.fields.map((f) => f.name);
  assert.deepEqual(names.slice(0, 8), ["logo", "denomination", "name", "tagline", "postcode", "address", "phone", "fax"]);
  assert.equal(names[8], "email");
  assert.ok(allDefs().some((d) => d.key === "setting:site"));
});

test("우편번호·대표 전화·팩스는 정수(숫자)만 받는다", () => {
  const def = getDef("setting:site")!;
  const ok = (v: Record<string, string>) => validateContent(def, { name: "샘플교회", ...v }).ok;
  assert.ok(ok({ postcode: "03187", phone: "0212345678", fax: "0212345679" }));
  assert.ok(ok({}), "셋 다 비워도 저장된다(선택)");
  for (const f of ["postcode", "phone", "fax"]) {
    assert.ok(!ok({ [f]: "12-345" }), `${f}: 하이픈`);
    assert.ok(!ok({ [f]: "12 345" }), `${f}: 공백`);
    assert.ok(!ok({ [f]: "12a45" }), `${f}: 글자`);
    assert.ok(!ok({ [f]: "１２３４５" }), `${f}: 전각 숫자`);
  }
  assert.ok(!ok({ postcode: "1234" }) && !ok({ postcode: "123456" }), "우편번호는 5자리");
  assert.ok(!ok({ phone: "123" }) && !ok({ fax: "1".repeat(16) }), "전화·팩스는 7~15자리");
  const r = validateContent(def, { name: "샘플교회", phone: "02-123-4567" });
  assert.ok(!r.ok && r.errors.phone, "안내 문구가 칸에 붙는다");
});

test("입력 칸: 숫자가 아닌 글자는 입력 중 지우고, 숫자 자판을 띄운다(digits)", () => {
  const fields = getDef("setting:site")!.fields.filter((f) => f.type === "text" && f.digits).map((f) => f.name);
  assert.deepEqual(fields, ["postcode", "phone", "fax"]);
  const ui = read("components/admin/fields.tsx");
  assert.match(ui, /inputMode=\{f\.type === "text" && f\.digits \? "numeric"/);
  assert.match(ui, /replace\(\/\\D\/g, ""\)/);
});

test("전화번호 보기 좋게(저장은 숫자만, 화면은 하이픈)", () => {
  assert.equal(digitsOnly("02-123-4567"), "021234567");
  assert.equal(formatPhone("021234567"), "02-123-4567");
  assert.equal(formatPhone("0212345678"), "02-1234-5678");
  assert.equal(formatPhone("0311234567"), "031-123-4567");
  assert.equal(formatPhone("01012345678"), "010-1234-5678");
  assert.equal(formatPhone("15881234"), "1588-1234");
  assert.equal(formatPhone("000-000-0000"), "000-000-0000", "이미 하이픈이 있으면 그대로");
  assert.equal(formatPhone(""), "");
  assert.equal(formatPhone(undefined), "");
});

test("우편번호가 바닥글·관리자 목록·검색엔진용 주소에 연결된다", () => {
  assert.match(read("components/site/site-footer.tsx"), /contact\.postcode/);
  assert.match(read("components/site/site-footer.tsx"), /formatPhone\(contact\.phone\)/);
  assert.match(read("app/admin/settings/page.tsx"), /data-edit-field="postcode"/);
  assert.match(read("app/page.tsx"), /postalCode: site\.contact\.postcode/);
  assert.match(read("src/db/site.ts"), /postcode: s\?\.postcode/);
  const s = read("app/admin/settings/page.tsx");
  assert.ok(s.indexOf('"postcode"') < s.indexOf('"address"') && s.indexOf('"address"') < s.indexOf('"phone"') && s.indexOf('"phone"') < s.indexOf('"fax"'));
});
