/**
 * 엑셀·구글 시트에서 복사한 글(칸은 탭, 줄은 줄바꿈)을 표 값({ head, rows })으로 바꾼다. 서버 없이 브라우저에서 쓴다.
 * - 맨 윗줄은 열 제목, 첫 열 제목이 "순서"이면 그 열은 버린다(화면에서 자동으로 매긴다)
 * - "4:19"처럼 시가 한 자리인 시각은 "04:19"로 맞춘다
 * - 따옴표로 감싼 칸(칸 안의 줄바꿈, "" 표기)을 푼다. 빈 줄·끝의 빈 열은 버린다
 */
import { cleanText } from "../content/validate";

export type SheetTable = { head: string[]; rows: string[][] };
export type SheetLimits = { maxCols: number; maxRows: number; maxCell: number };
export type SheetResult = { ok: true; table: SheetTable } | { ok: false; error: string };

const fail = (error: string): SheetResult => ({ ok: false, error });
const cpLen = (s: string) => Array.from(s).length;

export function parseTsv(text: string): string[][] {
  const t = text.replace(/\r\n?/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === "\t") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  row.push(cell); rows.push(row);
  return rows;
}

const tidy = (c: string) => {
  const s = cleanText(c.replace(/\s*\n\s*/g, " "), false);
  return /^\d:\d{2}$/.test(s) ? `0${s}` : s;
};

/** 칸 정리 + 빈 줄과 끝의 빈 열 제거 */
function lines(text: string): string[][] {
  const rows = parseTsv(text).map((r) => r.map(tidy)).filter((r) => r.some((c) => c !== ""));
  const width = rows.reduce((w, r) => { let n = r.length; while (n > 0 && r[n - 1] === "") n--; return Math.max(w, n); }, 0);
  return rows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ""));
}

const tooLong = (rows: string[][], max: number) => rows.some((r) => r.some((c) => cpLen(c) > max));

/** 붙여넣은 글 전체로 표를 새로 만든다(지금 표를 대신함) */
export function sheetToTable(text: string, lim: SheetLimits): SheetResult {
  const all = lines(text);
  if (all.length === 0) return fail("붙여넣은 내용이 비어 있습니다.");
  if (all.length < 2) return fail("제목 줄과 내용 줄이 필요합니다. 엑셀에서 맨 윗줄(제목)부터 표 전체를 복사해 주세요.");
  const cut = all[0][0] === "순서" ? 1 : 0;
  let n = all[0].length;
  while (n > 0 && all[0][n - 1] === "") n--; // 제목 줄 끝의 빈 칸은 열이 아니다
  const head = all[0].slice(cut, n);
  const rows = all.slice(1).map((r) => r.slice(cut));
  const wide = rows.findIndex((r) => r.slice(head.length).some((c) => c !== ""));
  if (wide >= 0) return fail(`${wide + 1}번째 줄이 제목보다 칸이 많습니다. 제목 줄까지 포함해서 다시 복사해 주세요.`);
  const blank = head.findIndex((h) => h === "");
  if (head.length === 0 || blank >= 0) return fail(`맨 윗줄(제목)의 ${blank + 1}번째 칸이 비어 있습니다. 제목을 채워서 다시 복사해 주세요.`);
  if (head.length > lim.maxCols) return fail(`열은 ${lim.maxCols}개까지 만들 수 있습니다. (지금 ${head.length}개)`);
  if (rows.length > lim.maxRows) return fail(`표는 ${lim.maxRows}줄까지 만들 수 있습니다. (지금 ${rows.length}줄)`);
  if (tooLong([head, ...rows], lim.maxCell)) return fail(`표의 한 칸은 ${lim.maxCell}자까지 쓸 수 있습니다.`);
  return { ok: true, table: { head, rows: rows.map((r) => r.slice(0, head.length)) } };
}

/** 지금 표 뒤에 줄을 이어 붙인다. 열 제목은 그대로 두고, 붙여넣은 제목 줄(같은 제목)은 건너뛴다 */
export function appendSheetRows(cur: SheetTable, text: string, lim: SheetLimits): SheetResult {
  let all = lines(text);
  if (all.length === 0) return fail("붙여넣은 내용이 비어 있습니다.");
  if (all[0][0] === "순서") all = all.map((r) => r.slice(1)); // 제목 줄의 "순서" 열은 모든 줄에서 버린다
  if (all[0].length === cur.head.length && all[0].every((h, i) => h === cur.head[i])) all = all.slice(1); // 같은 제목 줄은 건너뜀
  const width = all.reduce((w, r) => Math.max(w, r.length), 0);
  if (width > cur.head.length) return fail(`붙여넣은 내용의 열이 ${width}개로 지금 표의 열(${cur.head.length}개)보다 많습니다. 열 제목을 먼저 늘려 주세요.`);
  const added = all.map((r) => cur.head.map((_, i) => r[i] ?? ""));
  if (cur.rows.length + added.length > lim.maxRows) return fail(`표는 ${lim.maxRows}줄까지 만들 수 있습니다. (이어 붙이면 ${cur.rows.length + added.length}줄)`);
  if (tooLong(added, lim.maxCell)) return fail(`표의 한 칸은 ${lim.maxCell}자까지 쓸 수 있습니다.`);
  return { ok: true, table: { head: cur.head, rows: [...cur.rows, ...added] } };
}
