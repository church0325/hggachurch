import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { arrangeStaff } from "../src/lib/staff";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const P = (name: string, group?: string) => ({ name, role: "직분", ...(group ? { group } : {}) });
const names = (l: { name: string }[]) => l.map((p) => p.name);

test("섬기는 사람들 배열: 원로목사·당회장·담임목사는 최상단(1,2,3 번호 순), 하나만 있어도 최상단, 나머지는 구분별로 처음 나온 순서", () => {
  const all = arrangeStaff([P("장로A", "장로"), P("담임", "담임목사"), P("부목사A", "목회자"), P("원로", "원로목사"), P("당회장", "당회장"), P("장로B", "장로")]);
  assert.deepEqual(names(all.top), ["원로", "당회장", "담임"]); // 번호 순
  assert.deepEqual(all.groups.map(([g, l]) => [g, names(l)]), [["장로", ["장로A", "장로B"]], ["목회자", ["부목사A"]]]);

  const one = arrangeStaff([P("장로A", "장로"), P("담임", "담임목사")]);
  assert.deepEqual(names(one.top), ["담임"]);
  assert.deepEqual(one.groups.map(([g]) => g), ["장로"]);

  const two = arrangeStaff([P("담임", "담임목사"), P("원로", "원로목사")]); // 입력 순서와 무관하게 1→3
  assert.deepEqual(names(two.top), ["원로", "담임"]);
  assert.deepEqual(two.groups, []);

  const same = arrangeStaff([P("담임2", "담임목사"), P("담임1", "담임목사")]); // 같은 구분은 입력 순서 유지
  assert.deepEqual(names(same.top), ["담임2", "담임1"]);
});

test("구분이 없으면 '섬기는 사람들', 앞뒤 공백은 무시, 비어 있으면 아무것도 없다", () => {
  assert.deepEqual(arrangeStaff([P("가")]).groups.map(([g]) => g), ["섬기는 사람들"]);
  assert.deepEqual(names(arrangeStaff([P("가", " 담임목사 ")]).top), ["가"]);
  assert.deepEqual(arrangeStaff([]), { top: [], groups: [] });
});

test("편집 항목: 구분·이름·직분·E-mail·사진 순서(사역 없음), E-mail은 모양 검사, 줄 제목은 이름", () => {
  const def = getDef("list:staff")!;
  assert.deepEqual(def.fields.map((f) => f.name), ["group", "name", "role", "email", "photo"]);
  assert.deepEqual(def.fields.map((f) => f.label.split("(")[0]), ["구분", "이름", "직분", "E-mail", "사진"]);
  assert.equal(def.summary, "name");
  assert.ok(validateContent(def, [{ group: "담임목사", name: "홍길동", role: "목사", email: "a@example.org" }]).ok);
  assert.equal(validateContent(def, [{ name: "홍길동", email: "not-an-email" }]).ok, false);
  assert.equal(validateContent(def, [{ role: "목사" }]).ok, false); // 이름은 꼭 필요
  assert.match(read("../components/admin/edit-ui.tsx"), /it\.summary/);
});

test("섬기는 사람들 화면: 최상단 줄 + 구분별 격자, 사각형 사진, 사진 밑 가운데에 직분·이름, 구분선, E-mail", () => {
  const src = read("../app/about/staff/page.tsx");
  assert.match(src, /arrangeStaff\(/);
  assert.match(src, /className="staff-top"/);
  assert.match(src, /className="staff-photo"/);
  assert.match(src, /className="staff-who"/);
  assert.match(src, /className="staff-line"/);
  assert.doesNotMatch(src, /ministry|staff-work/); // 사역 항목은 없다
  assert.ok(src.indexOf("p.role") < src.indexOf("p.name}</strong>")); // 직분이 이름 앞
  assert.match(src, /mailto:/);
  assert.doesNotMatch(src, /Avatar/); // 원형 아바타 대신 사각형 사진
  const css = read("../app/globals.css");
  assert.match(css, /\.staff-photo \{[^}]*aspect-ratio: 4 ?\/ ?5[^}]*border-radius: 14px/);
  assert.doesNotMatch(css, /\.staff-photo \{[^}]*border-radius: 50%/);
  assert.match(css, /(^|\n)\.staff-card \{[^}]*background: #fff[^}]*border: 1px solid var\(--line\)[^}]*border-radius: 18px/); // 모든 카드(최상단·구분별)의 바탕·테두리
  assert.match(css, /\.staff-top \.staff-card \{[^}]*width: min\(100%, 300px\)/);
  assert.match(css, /\.staff-who \{[^}]*justify-content: center/);
  assert.match(css, /\.staff-line \{[^}]*border-top: 2px solid/);
  assert.match(css, /\.staff-email \{[^}]*text-align: center/);
  assert.match(src, /className="staff-area"/);
  assert.match(css, /\.staff-area \{ padding-left: 100px/);
  assert.match(css, /@media \(max-width: 700px\) \{ \.staff-area \{ padding-left: 0/);
  assert.match(css, /\.staff-top \{[^}]*justify-content: center/);
});
