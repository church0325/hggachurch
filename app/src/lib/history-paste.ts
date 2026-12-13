/**
 * 연혁 엑셀(연도 | 날짜 | 내용, 한 줄 = 일 하나)을 연혁 구조({ year, entries: [{ date?, lines }] })로 바꾼다.
 * - 맨 윗줄이 제목(연도/날짜/내용)이면 건너뛴다
 * - 연도 칸이 비어 있으면 위 줄의 연도를 이어받는다(첫 줄에만 쓰거나 셀을 병합한 경우). "1939년"처럼 써도 된다
 * - 내용 칸 안의 줄바꿈(Alt+Enter)은 내용의 여러 줄이 된다. 날짜는 쓴 그대로 둔다
 */
import { cleanText } from "../content/validate";
import { parseTsv } from "./sheet-paste";

export type HistoryEntry = { date?: string; lines: string[] };
export type HistoryRow = { year: string; entries: HistoryEntry[] };
export type HistoryLimits = { maxYears: number; maxEntries: number; maxLines: number; maxLine: number; maxDate: number };
export type HistoryResult = { ok: true; rows: HistoryRow[] } | { ok: false; error: string };

const fail = (error: string): HistoryResult => ({ ok: false, error });
const cpLen = (s: string) => Array.from(s).length;
const YEAR = /^(\d{4})\s*년?$/;

export function parseHistory(text: string, lim: HistoryLimits): HistoryResult {
  const raw = parseTsv(text).filter((r) => r.some((c) => c.trim() !== ""));
  if (raw.length === 0) return fail("붙여넣은 내용이 비어 있습니다.");
  const width = raw.reduce((w, r) => { let n = r.length; while (n > 0 && r[n - 1].trim() === "") n--; return Math.max(w, n); }, 0);
  if (width !== 3) return fail(`열은 연도 | 날짜 | 내용 3열이어야 합니다. (지금 ${width}열) 샘플 파일을 참고해 주세요.`);
  const first = raw[0];
  const header = /연도|년도/.test(first[0] ?? "") || (first[2] ?? "").trim() === "내용";
  const byYear = new Map<string, HistoryEntry[]>();
  let year = "";
  for (let i = header ? 1 : 0; i < raw.length; i++) {
    const n = i + 1; // 엑셀에서 보이는 줄 번호(제목 줄 포함)
    const [y = "", d = "", c = ""] = raw[i];
    const yc = cleanText(y, false);
    if (yc) {
      const m = YEAR.exec(yc);
      if (!m) return fail(`${n}번째 줄: 연도(${yc})는 숫자 4자리여야 합니다. (예: 1995)`);
      year = m[1];
    } else if (!year) return fail(`${n}번째 줄: 연도가 없습니다. 첫 줄에는 연도를 적어 주세요.`);
    const date = cleanText(d, false);
    if (cpLen(date) > lim.maxDate) return fail(`${n}번째 줄: 날짜는 ${lim.maxDate}자까지 쓸 수 있습니다.`);
    const lines = c.split("\n").map((l) => cleanText(l, false)).filter(Boolean);
    if (lines.length === 0) return fail(`${n}번째 줄: 내용이 비어 있습니다.`);
    if (lines.length > lim.maxLines) return fail(`${n}번째 줄: 내용은 ${lim.maxLines}줄까지 쓸 수 있습니다. (지금 ${lines.length}줄)`);
    if (lines.some((l) => cpLen(l) > lim.maxLine)) return fail(`${n}번째 줄: 내용 한 줄은 ${lim.maxLine}자까지 쓸 수 있습니다.`);
    const list = byYear.get(year) ?? [];
    if (list.length >= lim.maxEntries) return fail(`${year}년에는 일을 ${lim.maxEntries}개까지 넣을 수 있습니다.`);
    list.push(date ? { date, lines } : { lines });
    byYear.set(year, list);
  }
  if (byYear.size === 0) return fail("제목 줄 아래에 내용 줄이 없습니다.");
  if (byYear.size > lim.maxYears) return fail(`연도는 ${lim.maxYears}개까지 만들 수 있습니다. (지금 ${byYear.size}개)`);
  return { ok: true, rows: [...byYear].map(([y, entries]) => ({ year: y, entries })) };
}

/** 지금 연혁 뒤에 이어 붙인다: 있는 연도는 일을 뒤에 더하고, 없는 연도는 새로 만든다 */
export function mergeHistory(cur: HistoryRow[], add: HistoryRow[], lim: HistoryLimits): HistoryResult {
  const rows: HistoryRow[] = cur.map((r) => ({ ...r, entries: [...r.entries] }));
  for (const a of add) {
    const hit = rows.find((r) => r.year === a.year);
    if (hit) {
      if (hit.entries.length + a.entries.length > lim.maxEntries) return fail(`${a.year}년의 일이 ${lim.maxEntries}개를 넘습니다. (이어 붙이면 ${hit.entries.length + a.entries.length}개)`);
      hit.entries.push(...a.entries);
    } else rows.push({ year: a.year, entries: [...a.entries] });
  }
  if (rows.length > lim.maxYears) return fail(`연도는 ${lim.maxYears}개까지 만들 수 있습니다. (이어 붙이면 ${rows.length}개)`);
  return { ok: true, rows };
}
