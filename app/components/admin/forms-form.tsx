"use client";
import { useRef, useState, useTransition } from "react";
import { saveFormAction } from "../../src/content/actions";
import { FORM_CATEGORIES, FORM_EXTS, sniffDoc, type FormExt } from "../../src/lib/forms";

type F = { id: string; ext: FormExt; name: string; bytes: number };
type Initial = { id?: string; version?: number; status?: "draft" | "published"; title: string; category: string; code: string; note: string; files: F[] };
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`);
const NOTE: Record<FormExt, string> = { hwp: "한글 파일(편집용)", pdf: "PDF(보기·인쇄용)", hwpx: "한글 최신 형식(편집용)" };

/** 서식 한 건: 카테고리·번호·제목·설명 + 파일 3칸(hwp·pdf·hwpx). 파일은 고르면 바로 올라가고, 게시/임시저장을 눌러야 서식에 붙는다 */
export function FormsForm({ initial }: { initial: Initial }) {
  const [f, setF] = useState(initial);
  const [files, setFiles] = useState<Partial<Record<FormExt, F>>>(() => Object.fromEntries(initial.files.map((x) => [x.ext, x])));
  const [id, setId] = useState(initial.id);
  const [version, setVersion] = useState(initial.version);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [up, setUp] = useState<FormExt | null>(null);
  const [busy, start] = useTransition();
  const refs = useRef<Partial<Record<FormExt, HTMLInputElement | null>>>({});
  const cat = FORM_CATEGORIES.find((c) => c.slug === f.category);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setMsg(null);
    const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
    const kind = sniffDoc(head);
    if (!kind) { setMsg({ ok: false, text: "한글(hwp, hwpx) 또는 PDF 파일만 올릴 수 있습니다." }); return; }
    setUp(kind);
    try {
      const r = await fetch(`/api/admin/upload-file?name=${encodeURIComponent(file.name)}`, { method: "POST", body: file });
      const j = (await r.json()) as { ok: boolean; fileId?: string; ext?: FormExt; name?: string; bytes?: number; message?: string };
      if (!j.ok || !j.fileId) setMsg({ ok: false, text: j.message ?? "올리지 못했습니다." });
      else setFiles((p) => ({ ...p, [j.ext as FormExt]: { id: j.fileId!, ext: j.ext as FormExt, name: j.name ?? file.name, bytes: j.bytes ?? file.size } }));
    } catch { setMsg({ ok: false, text: "올리지 못했습니다. 연결을 확인해 주세요." }); }
    setUp(null);
  };

  const save = (status: "draft" | "published") => start(async () => {
    setMsg(null); setErrors({});
    const r = await saveFormAction({ title: f.title, category: f.category, code: f.code, note: f.note }, FORM_EXTS.flatMap((e) => (files[e] ? [files[e]!.id] : [])), status, id, version);
    if (r.ok) {
      setMsg({ ok: true, text: status === "published" ? "게시했습니다." : "임시저장했습니다." });
      if (!id) { setId(r.id); setVersion(1); history.replaceState(null, "", `/admin/forms/edit?id=${r.id}`); }
      else setVersion((v) => (v ?? 1) + 1);
      setF((p) => ({ ...p, status }));
    } else { setErrors(r.errors ?? {}); setMsg({ ok: false, text: r.message }); }
  });

  return (
    <form className="adm-card pf" onSubmit={(e) => e.preventDefault()}>
      <label className="pf-field"><span className="pf-lab">카테고리</span>
        <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{FORM_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.full}</option>)}</select>
      </label>
      <label className="pf-field"><span className="pf-lab">서식번호</span>
        <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder={`${cat?.code ?? "가"}-01`} maxLength={5} aria-invalid={!!errors.code} />
        {errors.code && <span className="eu-err" role="alert">{errors.code}</span>}
      </label>
      <label className="pf-field"><span className="pf-lab">제목</span>
        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={80} aria-invalid={!!errors.title} />
        {errors.title && <span className="eu-err" role="alert">{errors.title}</span>}
      </label>
      <label className="pf-field"><span className="pf-lab">설명(선택, 목록 제목 아래 작게 보임)</span>
        <input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} maxLength={200} aria-invalid={!!errors.note} />
        {errors.note && <span className="eu-err" role="alert">{errors.note}</span>}
      </label>
      <div className="pf-field"><span className="pf-lab">파일(형식마다 하나, 하나 이상 필요)</span>
        <ul className="pf-images">
          {FORM_EXTS.map((e) => {
            const cur = files[e];
            return (
              <li key={e}>
                <div><strong>{e.toUpperCase()}</strong> <span className="muted">{NOTE[e]}</span><br />
                  {cur ? <span>{cur.name} <span className="muted">({kb(cur.bytes)})</span></span> : <span className="muted">{up === e ? "올리는 중…" : "올린 파일 없음"}</span>}
                </div>
                <input ref={(el) => { refs.current[e] = el; }} type="file" accept={`.${e}`} hidden onChange={(ev) => { void upload(ev.target.files?.[0]); ev.target.value = ""; }} />
                <button type="button" onClick={() => refs.current[e]?.click()} disabled={!!up}>{cur ? "바꾸기" : "파일 고르기"}</button>
                {cur && <button type="button" className="pf-del" onClick={() => setFiles((p) => { const n = { ...p }; delete n[e]; return n; })}>빼기</button>}
              </li>
            );
          })}
        </ul>
        {errors.files && <span className="eu-err" role="alert">{errors.files}</span>}
      </div>
      {msg && <p className={msg.ok ? "pf-ok" : "error"} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
      <div className="pf-actions adm-row">
        <button type="button" className="btn" disabled={busy || !!up} onClick={() => save("published")}>{f.status === "published" ? "저장하기(게시 중)" : "게시하기"}</button>
        <button type="button" className="ghost" disabled={busy || !!up} onClick={() => save("draft")}>{f.status === "published" ? "내려서 임시저장" : "임시저장"}</button>
        <a className="btn ghost" href="/admin/forms">목록으로</a>
      </div>
    </form>
  );
}
