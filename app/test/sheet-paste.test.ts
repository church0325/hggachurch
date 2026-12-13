import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { appendSheetRows, sheetToTable } from "../src/lib/sheet-paste";

const L = { maxCols: 8, maxRows: 60, maxCell: 100 };
const T = (...rows: string[][]) => rows.map((r) => r.join("\t")).join("\n");
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("엑셀 복사 글(탭·줄바꿈)을 표로: 맨 윗줄은 제목, '순서' 열은 버리고, 4:19는 04:19로", () => {
  const r = sheetToTable(T(["순서", "장소", "새벽기도회", "주일 2부"], ["1", "가상아파트 앞", "4:19", ""], ["2", "가상편의점", "04:21", "9:50"]), L);
  assert.deepEqual(r, { ok: true, table: { head: ["장소", "새벽기도회", "주일 2부"], rows: [["가상아파트 앞", "04:19", ""], ["가상편의점", "04:21", "09:50"]] } });
});

test("'순서' 열이 없어도 되고, 윈도 줄바꿈·끝의 빈 줄·빈 열은 정리한다", () => {
  const r = sheetToTable("장소\t수요예배\t\r\n가상마을회관\t18:30\t\r\n\r\n", L);
  assert.deepEqual(r, { ok: true, table: { head: ["장소", "수요예배"], rows: [["가상마을회관", "18:30"]] } });
});

test("따옴표 칸: 칸 안의 줄바꿈과 \"\"를 풀어 준다", () => {
  const r = sheetToTable('장소\t비고\n가상역 "1번"\t"앞 차는\n뒤로"\n"가상 ""정문"""\t-', L);
  assert.deepEqual(r, { ok: true, table: { head: ["장소", "비고"], rows: [['가상역 "1번"', "앞 차는 뒤로"], ['가상 "정문"', "-"]] } });
});

test("붙여넣기 오류: 한 줄뿐, 제목 빈 칸, 한도 초과, 제목보다 넓은 줄", () => {
  const bad = (text: string, re: RegExp) => { const r = sheetToTable(text, L); assert.ok(!r.ok && re.test(r.error), JSON.stringify(r)); };
  bad("", /비어/);
  bad("장소\t시간", /내용 줄/);
  bad(T(["장소", "", "수요"], ["a", "b", "c"]), /제목/);
  bad(T(Array.from({ length: 9 }, (_, i) => `열${i}`), Array.from({ length: 9 }, () => "x")), /열은 8개/);
  bad(["장소", ...Array.from({ length: 61 }, (_, i) => `정류장${i}`)].join("\n"), /60줄/);
  bad(T(["장소", "시간"], ["가".repeat(101), "04:00"]), /100자/);
  bad(T(["장소", "시간"], ["가", "04:00", "넘침"]), /1번째 줄이 제목보다/);
});

test("이어 붙이기: 열 제목은 그대로, 같은 제목 줄과 '순서' 열은 건너뛰고, 줄 수 한도를 지킨다", () => {
  const cur = { head: ["장소", "새벽기도회"], rows: [["가상아파트 앞", "04:19"]] };
  const ok = appendSheetRows(cur, T(["순서", "장소", "새벽기도회"], ["2", "가상편의점", "4:21"], ["3", "가상초등학교", "04:25"]), L);
  assert.deepEqual(ok, { ok: true, table: { head: ["장소", "새벽기도회"], rows: [["가상아파트 앞", "04:19"], ["가상편의점", "04:21"], ["가상초등학교", "04:25"]] } });
  const noHead = appendSheetRows(cur, T(["가상시장", "04:30"]), L); // 머리 줄 없이 내용만
  assert.deepEqual(noHead, { ok: true, table: { head: cur.head, rows: [["가상아파트 앞", "04:19"], ["가상시장", "04:30"]] } });
  const wide = appendSheetRows(cur, T(["가", "04:30", "x"]), L);
  assert.ok(!wide.ok && /열/.test(wide.error));
  const full = appendSheetRows({ head: ["장소"], rows: Array.from({ length: 60 }, () => ["a"]) }, "b", L);
  assert.ok(!full.ok && /60줄/.test(full.error));
});

test("표 입력 칸에 엑셀 붙여넣기 상자가 있고, 표가 아직 없을 때도 쓸 수 있다", () => {
  const src = read("../components/admin/fields.tsx");
  assert.match(src, /sheetToTable\(/);
  assert.match(src, /appendSheetRows\(/);
  assert.match(src, /<SheetPaste[^>]*>[\s\S]*<SheetPaste/); // 표가 없을 때와 있을 때 모두
  assert.match(read("../components/admin/sheet-import.tsx"), /엑셀에서 붙여넣기/);
});

test("엑셀 붙여넣기 탭: 샘플 .xlsx 내려받기 안내가 붙여넣기 탭에서 바로 보인다(차량운행·연혁·표 공통)", () => {
  const src = read("../components/admin/sheet-import.tsx");
  assert.match(src, /className="eu-linkbtn" onClick=\{download\}>\{sample\.file\}/);
  // 안내는 붙여넣기 탭 안에 있고, 내려받기는 샘플 탭과 같은 함수를 쓴다
  const pasteTab = src.split('tab === "paste" ? (')[1].split(") : (")[0];
  assert.match(pasteTab, /eu-sample-hint/);
  assert.equal((src.match(/onClick=\{download\}/g) ?? []).length, 2);
  assert.match(read("../src/lib/sample-sheets.ts"), /file: "차량운행-샘플\.xlsx"/);
  assert.match(read("../app/globals.css"), /\.eu-linkbtn \{/);
});
