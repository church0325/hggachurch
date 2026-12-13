"use client";
import { useState } from "react";
import { buildXlsx } from "../../src/lib/xlsx";
import type { SampleSheet } from "../../src/lib/sample-sheets";

export type ApplyResult = { ok: true; message: string } | { ok: false; error: string };

/**
 * 엑셀 붙여넣기 상자(표·연혁 공통). 두 탭: "붙여넣기"(복사한 글을 변환해 아래 입력칸을 채움) / "샘플 파일"(엑셀 모양 안내 + 샘플 .xlsx 내려받기).
 * canAppend = 지금 내용이 있어 "이어 붙이기"를 고를 수 있을 때. 결과는 아래 입력칸에서 확인·수정한 뒤 저장한다.
 */
export function SheetImport({ guide, sample, canAppend, defaultMode, apply }: {
  guide: string; sample: SampleSheet; canAppend: boolean; defaultMode: "replace" | "append";
  apply: (text: string, mode: "replace" | "append") => ApplyResult;
}) {
  const [tab, setTab] = useState<"paste" | "sample">("paste");
  const [text, setText] = useState("");
  const [mode, setMode] = useState<"replace" | "append">(defaultMode);
  const [msg, setMsg] = useState<{ err?: string; ok?: string }>({});
  const run = () => {
    const r = apply(text, canAppend ? mode : "replace");
    if (!r.ok) return setMsg({ err: r.error });
    setText("");
    setMsg({ ok: r.message });
  };
  const download = () => {
    const bytes = buildXlsx([{ name: "샘플", rows: sample.rows }, { name: "작성 방법", rows: [["작성 방법"], ...sample.notes.map((n) => [n])] }]);
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = sample.file;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return (
    <details className="eu-paste">
      <summary>엑셀에서 붙여넣기</summary>
      <div className="eu-tabs" role="tablist" aria-label="엑셀 붙여넣기">
        <button type="button" role="tab" aria-selected={tab === "paste"} onClick={() => setTab("paste")}>붙여넣기</button>
        <button type="button" role="tab" aria-selected={tab === "sample"} onClick={() => setTab("sample")}>샘플 파일</button>
      </div>
      {tab === "paste" ? (
        <div role="tabpanel">
          <p className="muted eu-note">{guide}</p>
          <p className="muted eu-note eu-sample-hint">
            처음이라면 샘플 엑셀 <button type="button" className="eu-linkbtn" onClick={download}>{sample.file}</button>을 받아 같은 모양으로 작성한 뒤 복사해 붙여넣으세요. (열 구성과 작성 방법은 '샘플 파일' 탭)
          </p>
          <textarea rows={5} value={text} aria-label="엑셀에서 복사한 내용 붙여넣기" placeholder="여기에 붙여넣기" onChange={(e) => { setText(e.target.value); setMsg({}); }} />
          {canAppend && (
            <div className="eu-row" role="radiogroup" aria-label="붙여넣는 방법">
              <label className="eu-check"><input type="radio" name="paste-mode" checked={mode === "append"} onChange={() => setMode("append")} /> 지금 내용 뒤에 이어 붙이기</label>
              <label className="eu-check"><input type="radio" name="paste-mode" checked={mode === "replace"} onChange={() => setMode("replace")} /> 지금 내용을 모두 바꾸기</label>
            </div>
          )}
          <button type="button" className="eu-add" disabled={text.trim() === ""} onClick={run}>변환해서 넣기</button>
          {msg.err && <p className="eu-err" role="alert">{msg.err}</p>}
          {msg.ok && <p className="muted eu-note" role="status">{msg.ok}</p>}
        </div>
      ) : (
        <div role="tabpanel">
          <p className="eu-note"><strong>열 구성</strong>: {sample.columns}</p>
          <ul className="eu-notes">{sample.notes.map((n) => <li key={n}>{n}</li>)}</ul>
          <button type="button" className="eu-add" onClick={download}>샘플 엑셀 파일 내려받기 (.xlsx)</button>
        </div>
      )}
    </details>
  );
}
