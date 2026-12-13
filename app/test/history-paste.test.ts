import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { mergeHistory, parseHistory } from "../src/lib/history-paste";
import { buildXlsx } from "../src/lib/xlsx";
import { SAMPLE_HISTORY, SAMPLE_SHUTTLE, SAMPLE_TABLE, toTsv } from "../src/lib/sample-sheets";
import { sheetToTable } from "../src/lib/sheet-paste";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";

const L = { maxYears: 150, maxEntries: 20, maxLines: 10, maxLine: 200, maxDate: 20 };
const T = (...rows: string[][]) => rows.map((r) => r.join("\t")).join("\n");
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("연혁 엑셀(연도|날짜|내용)을 연도별 묶음으로: 제목 줄 건너뜀, 빈 연도는 위 연도 이어받음, 셀 안 줄바꿈은 여러 줄", () => {
  const r = parseHistory(T(["연도", "날짜", "내용"], ["1939", "5. 7", "첫 예배"], ["", "12. 25", '"성탄 예배\n첫 성가대"'], ["1950", "", "가상 사건"], ["1939년", "", "같은 해 추가"]), L);
  assert.deepEqual(r, { ok: true, rows: [
    { year: "1939", entries: [{ date: "5. 7", lines: ["첫 예배"] }, { date: "12. 25", lines: ["성탄 예배", "첫 성가대"] }, { lines: ["같은 해 추가"] }] },
    { year: "1950", entries: [{ lines: ["가상 사건"] }] },
  ] });
});

test("연혁 붙여넣기 오류: 비어 있음, 열 수, 연도 없음·잘못된 연도, 내용 없음, 한도", () => {
  const bad = (text: string, re: RegExp, lim = L) => { const r = parseHistory(text, lim); assert.ok(!r.ok && re.test(r.error), JSON.stringify(r)); };
  bad("", /비어/);
  bad(T(["1939", "첫 예배"]), /3열|연도.*날짜.*내용/);
  bad(T(["", "5. 7", "첫 예배"]), /1번째 줄.*연도/);
  bad(T(["19x9", "5. 7", "첫 예배"]), /연도/);
  bad(T(["1939", "5. 7", ""]), /내용/);
  bad(T(["1939", "x".repeat(21), "첫"]), /날짜.*20자/);
  bad(T(["1939", "", "가".repeat(201)]), /200자/);
  bad(T(["1939", "", Array.from({ length: 11 }, (_, i) => `줄${i}`).join("\n")].map((c, i) => (i === 2 ? `"${c}"` : c))), /10줄/);
  bad(Array.from({ length: 3 }, (_, i) => T([`${1900 + i}`, "", "사건"])).join("\n"), /2개/, { ...L, maxYears: 2 });
  bad(Array.from({ length: 3 }, () => T(["1939", "", "사건"])).join("\n"), /2개|20/, { ...L, maxEntries: 2 });
});

test("이어 붙이기: 있는 연도는 일을 뒤에 더하고 없는 연도는 새로 만든다. 한도 검사", () => {
  const cur = [{ year: "1939", entries: [{ date: "5. 7", lines: ["첫 예배"] }] }];
  const add = parseHistory(T(["1939", "12. 25", "성탄"], ["2001", "", "새 예배당"]), L);
  assert.ok(add.ok);
  const m = mergeHistory(cur, (add as { ok: true; rows: never[] }).rows, L);
  assert.deepEqual(m, { ok: true, rows: [{ year: "1939", entries: [{ date: "5. 7", lines: ["첫 예배"] }, { date: "12. 25", lines: ["성탄"] }] }, { year: "2001", entries: [{ lines: ["새 예배당"] }] }] });
  const over = mergeHistory(cur, [{ year: "1939", entries: [{ lines: ["a"] }, { lines: ["b"] }] }], { ...L, maxEntries: 2 });
  assert.ok(!over.ok && /1939/.test(over.error));
  const years = mergeHistory(cur, [{ year: "2001", entries: [{ lines: ["a"] }] }], { ...L, maxYears: 1 });
  assert.ok(!years.ok && /1개/.test(years.error));
  // 결과는 편집 항목의 입력 규칙에 맞는다
  const def = getDef("list:history")!;
  assert.ok(m.ok && validateContent(def, m.rows).ok);
});

test("샘플 엑셀 내용은 붙여넣기 분석을 그대로 통과한다(연혁·차량운행·일반 표)", () => {
  const h = parseHistory(toTsv(SAMPLE_HISTORY), L);
  assert.ok(h.ok && h.rows.length >= 2 && validateContent(getDef("list:history")!, h.rows).ok);
  assert.ok(SAMPLE_HISTORY[0].join() === "연도,날짜,내용");
  const s = sheetToTable(toTsv(SAMPLE_SHUTTLE), { maxCols: 8, maxRows: 60, maxCell: 100 });
  assert.ok(s.ok && s.table.head[0] === "장소" && s.table.rows.length >= 3);
  const t = sheetToTable(toTsv(SAMPLE_TABLE), { maxCols: 6, maxRows: 40, maxCell: 100 });
  assert.ok(t.ok);
});

test("엑셀 파일(.xlsx) 만들기: 압축 묶음 안에 필요한 부품이 있고, 글자·특수문자가 안전하게 들어간다", () => {
  const bytes = buildXlsx([{ name: "샘플", rows: [["연도", "날짜", "내용"], ["1939", "5. 7", 'A&B <c> "d"\n둘째 줄']] }, { name: "작성 방법", rows: [["설명"]] }]);
  assert.equal(String.fromCharCode(bytes[0], bytes[1]), "PK");
  const text = new TextDecoder().decode(bytes);
  for (const name of ["[Content_Types].xml", "_rels/.rels", "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/worksheets/sheet1.xml", "xl/worksheets/sheet2.xml"]) assert.ok(text.includes(name), name);
  assert.ok(text.includes("A&amp;B &lt;c&gt; &quot;d&quot;"));
  assert.ok(text.includes('name="샘플"'));
  assert.ok(text.includes('xml:space="preserve"'));
  assert.ok(text.includes('<cellStyle name="Normal"')); // 기본 스타일 선언(없으면 일부 프로그램이 경고)
});

test("편집 화면: 연혁에 붙여넣기 방식 표시, 붙여넣기·샘플 파일 두 탭, 목록 줄 수 한도는 항목 선언을 따른다", () => {
  assert.equal(getDef("list:history")!.paste, "history");
  assert.equal((getDef("setting:shuttle")!.fields[0] as { of: { name: string; sample?: string }[] }).of.find((f) => f.name === "table")?.sample, "shuttle");
  const imp = read("../components/admin/sheet-import.tsx");
  assert.match(imp, /role="tablist"/);
  assert.match(imp, /엑셀에서 붙여넣기/);
  assert.match(imp, /샘플 파일/);
  assert.match(imp, /buildXlsx\(/);
  assert.match(imp, /download=|\.download\s*=/);
  const ui = read("../components/admin/edit-ui.tsx");
  assert.match(ui, /<HistoryPaste/);
  assert.doesNotMatch(ui, /max: 100, summary/);
  assert.match(ui, /it\.maxRows/);
  assert.match(read("../components/admin/fields.tsx"), /<SheetImport/);
});
