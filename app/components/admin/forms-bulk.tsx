"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { bulkSaveFormsAction, listFormCodesAction, type BulkResult } from "../../src/content/actions";
import { FORM_CATEGORIES, FORM_EXTS, MAX_DOC, groupFormFiles, sniffDoc, type FormExt } from "../../src/lib/forms";

type Item = { name: string; file: File };
type Existing = { category: string; code: string; title: string; exts: FormExt[] };
const MAX_GROUPS = 30;

/** 여러 서식 파일을 한꺼번에: 파일 이름(`[가. 교회] 가-01_서식명.hwp`)으로 같은 서식끼리 묶고, 미리보기를 확인한 뒤 올린다 */
export function FormsBulk() {
  const [items, setItems] = useState<Item[]>([]);
  const [existing, setExisting] = useState<Existing[]>([]);
  const [busy, setBusy] = useState("");
  const [results, setResults] = useState<BulkResult[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { void listFormCodesAction().then(setExisting); }, [results]);

  const { groups, rejected } = useMemo(() => groupFormFiles(items), [items]);
  const rows = groups.map((g) => {
    const ex = existing.find((e) => e.category === g.category && e.code === g.code);
    const big = FORM_EXTS.some((e) => (g.files[e]?.file.size ?? 0) > MAX_DOC);
    return { g, ex, big };
  });
  const tooMany = groups.length > MAX_GROUPS;

  const pick = (list: FileList | null) => {
    if (!list) return;
    setResults(null); setErr(null);
    setItems((prev) => {
      const map = new Map(prev.map((i) => [i.name.normalize("NFC"), i]));
      for (const f of Array.from(list)) map.set(f.name.normalize("NFC"), { name: f.name.normalize("NFC"), file: f });
      return [...map.values()];
    });
  };

  const run = async () => {
    setErr(null); setResults(null);
    const out = [];
    let done = 0;
    const total = rows.reduce((n, r) => n + FORM_EXTS.filter((e) => r.g.files[e]).length, 0);
    try {
      for (const { g } of rows) {
        const fileIds: Partial<Record<FormExt, string>> = {};
        for (const e of FORM_EXTS) {
          const it = g.files[e];
          if (!it) continue;
          setBusy(`파일 올리는 중 ${++done}/${total}`);
          const head = new Uint8Array(await it.file.slice(0, 64).arrayBuffer());
          if (sniffDoc(head) !== e) throw new Error(`${it.name}: 파일 내용이 ${e.toUpperCase()} 형식이 아닙니다.`);
          const r = await fetch(`/api/admin/upload-file?name=${encodeURIComponent(it.name)}`, { method: "POST", body: it.file });
          const j = (await r.json()) as { ok: boolean; fileId?: string; message?: string };
          if (!j.ok || !j.fileId) throw new Error(`${it.name}: ${j.message ?? "올리지 못했습니다."}`);
          fileIds[e] = j.fileId;
        }
        out.push({ category: g.category, code: g.code, title: g.title, fileIds });
      }
      setBusy("서식으로 등록하는 중…");
      const r = await bulkSaveFormsAction(out);
      if (!r.ok) throw new Error(r.message);
      setResults(r.results);
      setItems([]);
    } catch (e) { setErr(`${(e as Error).message} 올린 파일은 24시간 뒤 자동으로 정리됩니다. 문제를 고치고 다시 시도해 주세요.`); }
    setBusy("");
  };

  return (
    <section className="adm-card" aria-busy={!!busy}>
      <p className="adm-hint">파일 이름이 <code>[가. 교회] 가-01_교회 설립 인가 청원서.hwp</code> 모양이면 같은 번호(가-01)의 hwp·pdf·hwpx를 한 서식으로 묶습니다. 이미 있는 서식이면 올린 형식의 파일만 바꿉니다. 한 번에 {MAX_GROUPS}건까지 올릴 수 있습니다.</p>
      <input ref={input} type="file" multiple accept=".hwp,.hwpx,.pdf" hidden onChange={(e) => { pick(e.target.files); e.target.value = ""; }} />
      <div className="adm-row">
        <button type="button" className="btn" disabled={!!busy} onClick={() => input.current?.click()}>파일 고르기(여러 개)</button>
        {items.length > 0 && <button type="button" className="ghost" disabled={!!busy} onClick={() => { setItems([]); setResults(null); }}>모두 비우기</button>}
      </div>
      {err && <p className="error" role="alert">{err}</p>}
      {busy && <p role="status"><strong>{busy}</strong> — 끝날 때까지 이 화면을 닫지 마세요.</p>}
      {results && (
        <div className="adm-ok" role="status">
          <p>{results.filter((r) => r.ok).length}건을 올렸습니다{results.some((r) => !r.ok) ? ` (실패 ${results.filter((r) => !r.ok).length}건)` : ""}.</p>
          <ul>{results.map((r) => <li key={r.code}>{r.code} {r.title} — {r.ok ? (r.mode === "new" ? "새 서식" : "파일 교체") : `실패: ${r.message}`}</li>)}</ul>
          <a className="btn ghost" href="/admin/forms">서식 목록 보기</a>
        </div>
      )}
      {rows.length > 0 && !results && (
        <>
          <h2>미리보기 <small className="muted">서식 {rows.length}건 · 파일 {items.length - rejected.length}개</small></h2>
          {tooMany && <p className="error" role="alert">한 번에 {MAX_GROUPS}건까지 올릴 수 있습니다. 파일을 나누어 올려 주세요.</p>}
          <ul className="adm-list">
            {rows.map(({ g, ex, big }) => (
              <li key={`${g.category}/${g.code}`}>
                <span className={`ab-status ${ex ? "draft" : "published"}`}>{ex ? "파일 교체" : "새 서식"}</span>
                <div className="adm-item">
                  <strong>{g.code} {ex?.title ?? g.title}</strong>
                  <span>{FORM_CATEGORIES.find((c) => c.slug === g.category)?.label} · {FORM_EXTS.filter((e) => g.files[e]).map((e) => e.toUpperCase()).join(" · ")}{big ? " · ⚠ 10MB 초과 파일 있음" : ""}</span>
                </div>
              </li>
            ))}
          </ul>
          <div className="adm-row"><button type="button" className="btn" disabled={!!busy || tooMany || rows.some((r) => r.big)} onClick={run}>{rows.length}건 올리기</button></div>
        </>
      )}
      {rejected.length > 0 && !results && (
        <div className="adm-card adm-note">
          <p><strong>이름 규칙에 맞지 않아 제외한 파일 {rejected.length}개</strong> — 이 파일들은 “+ 새 서식”에서 하나씩 올려 주세요.</p>
          <ul>{rejected.map((r) => <li key={r.name}>{r.name}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
