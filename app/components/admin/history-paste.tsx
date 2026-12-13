"use client";
import { mergeHistory, parseHistory, type HistoryRow } from "../../src/lib/history-paste";
import { SAMPLES } from "../../src/lib/sample-sheets";
import { SheetImport } from "./sheet-import";

/** 교회 연혁 편집 항목 맨 위의 엑셀 붙여넣기(연도 | 날짜 | 내용). 결과는 아래 연도 카드에서 확인하고 저장한다 */
export function HistoryPaste({ rows, maxYears, onChange }: { rows: Record<string, unknown>[]; maxYears: number; onChange: (rows: Record<string, unknown>[]) => void }) {
  const lim = { maxYears, maxEntries: 20, maxLines: 10, maxLine: 200, maxDate: 20 };
  return (
    <SheetImport
      guide="엑셀에서 연도 | 날짜 | 내용 3열(맨 윗줄은 제목)을 드래그해 복사(Ctrl+C / ⌘C)한 뒤 붙여넣습니다. 같은 연도는 첫 줄에만 써도 됩니다."
      sample={SAMPLES.history}
      canAppend={rows.length > 0}
      defaultMode="append"
      apply={(text, mode) => {
        const parsed = parseHistory(text, lim);
        if (!parsed.ok) return parsed;
        const res = mode === "append" ? mergeHistory(rows as unknown as HistoryRow[], parsed.rows, lim) : parsed;
        if (!res.ok) return res;
        onChange(res.rows as unknown as Record<string, unknown>[]);
        const n = parsed.rows.reduce((s, r) => s + r.entries.length, 0);
        return { ok: true, message: `${parsed.rows.length}개 연도, ${n}개 일을 ${mode === "append" ? "이어 붙였습니다" : "넣었습니다"}. 아래에서 확인하고 저장해 주세요.` };
      }}
    />
  );
}
