"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { deletePostAction, savePostAction, unpublishPostAction } from "../../src/content/actions";
import { afterSave, planUploads, postButtons, TOAST_MS } from "../../src/lib/post-flow";
import { Toast } from "../site/toast";
import { ALT_REQUIRED_NOTE } from "../../src/lib/alt-text";
import { uploadPostImage } from "./image-process";
import { convertAndUploadPdf, type PdfOpts } from "./pdf-convert";
import { decodeSermon, encodeSermon, SEASON_MAX, type Sermon } from "../../src/lib/sermon";
import { sermonThumb } from "../../src/lib/sermon";
import { youtubeId } from "../../src/lib/youtube";
import { ComboInput } from "./combo-input";

type Img = { path: string; alt: string };
type Initial = { id?: string; version?: number; status?: "draft" | "published"; title: string; date: string; summary: string; body: string; images: Img[] };
type Res = { ok: true; id: string; status: "draft" | "published" } | { ok: false; message: string; errors?: Record<string, string>; conflict?: true };

const bulletinTitle = (d: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? `${m[1]}년 ${+m[2]}월 ${+m[3]}일 주보` : "주보"; };

/** 글 한 건 쓰기·고치기. 임시저장(방문자에게 안 보임) / 게시하기(바로 보임) */
export function PostForm({ board, initial, maxImages, altRequired, pdf, services, seasons }: { board: string; initial: Initial; maxImages: number; altRequired: boolean; pdf?: PdfOpts; services?: { slug: string; label: string }[]; seasons?: string[] }) {
  const [f, setF] = useState(initial);
  // 말씀나눔: 유튜브 주소·본문(성경 구절)·설교자·예배 구분. 글 본문 칸에 JSON 으로 저장된다
  const isSermon = board === "sermon";
  const [sm, setSm] = useState<Sermon>(() => decodeSermon(initial.body) ?? { youtube: "", scripture: "", preacher: "", service: services?.[0]?.slug ?? "" });
  const smVid = isSermon ? youtubeId(sm.youtube) : null;
  const [id, setId] = useState(initial.id);
  const [version, setVersion] = useState(initial.version);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, startSave] = useTransition();
  const [up, setUp] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; to: string | null } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // 토스트는 2초 보인다. 게시했으면 그 뒤 방문자 상세 화면으로 이동(고치기 화면을 대체해, 뒤로 가기로 낡은 폼에 돌아오지 않는다)
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => { if (toast.to) location.replace(toast.to); else setToast(null); }, TOAST_MS);
    return () => clearTimeout(t);
  }, [toast]);
  const buttons = postButtons({ id: initial.id, status: initial.status ?? "draft" });
  const set = <K extends keyof Initial>(k: K, v: Initial[K]) => setF((p) => ({ ...p, [k]: v }));

  const docName = board === "bulletin" ? "주보" : "첨부 문서";
  /** 파일 칸 하나로 사진·PDF를 여러 개 한 번에: 고른 순서대로 올리고(PDF는 쪽마다 사진으로), 올린 뒤 아래 목록에서 순서를 옮긴다 */
  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setMsg(null);
    const plan = planUploads(Array.from(files), !!pdf);
    const all = Array.from(files);
    let room = Math.max(0, maxImages - f.images.length);
    const added: Img[] = [];
    const notes: string[] = [];
    let pdfPages = 0;
    for (let n = 0; n < plan.items.length; n++) {
      const { index, kind } = plan.items[n];
      const file = all[index];
      if (room <= 0) { notes.push(`사진은 ${maxImages}장까지 올릴 수 있어 ${plan.items.length - n}개는 올리지 않았습니다.`); break; }
      const label = plan.items.length > 1 ? ` (${n + 1}/${plan.items.length})` : "";
      try {
        if (kind === "pdf") {
          setUp(`PDF 올리는 중${label}`);
          const paths = await convertAndUploadPdf(file, { ...pdf!, maxPages: Math.min(pdf!.maxPages, room) }, setUp);
          for (const path of paths) { added.push({ path, alt: `${docName} ${f.images.length + added.length + 1}쪽` }); room--; pdfPages++; }
        } else {
          setUp(`사진 올리는 중${label}`);
          added.push({ path: await uploadPostImage(file), alt: "" }); room--;
        }
      } catch (e) { notes.push(`${file.name}: ${e instanceof Error ? e.message : "올리지 못했습니다."}`); }
    }
    setUp(null);
    if (fileRef.current) fileRef.current.value = "";
    if (plan.skipped.length) notes.push(`사진${pdf ? "·PDF" : ""}만 올릴 수 있어 ${plan.skipped.join(", ")}은(는) 올리지 않았습니다.`);
    setF((p) => ({
      ...p,
      title: pdfPages > 0 ? p.title || `${p.date} ${docName}` : p.title,
      images: [...p.images, ...added.filter((a) => !p.images.some((x) => x.path === a.path))],
    }));
    setMsg(notes.length ? { ok: false, text: notes.join(" ") } : null);
  };
  const move = (i: number, d: -1 | 1) => setF((p) => { const n = p.images.slice(); const j = i + d; if (j < 0 || j >= n.length) return p; [n[i], n[j]] = [n[j], n[i]]; return { ...p, images: n }; });

  const save = (status: "draft" | "published") => {
    setMsg(null); setErrors({});
    startSave(async () => {
      const r = (await savePostAction(board, { title: board === "bulletin" ? bulletinTitle(f.date) : f.title, date: f.date, summary: isSermon ? "" : f.summary, body: isSermon ? encodeSermon(sm) : f.body, images: isSermon ? [] : f.images }, status, id, version)) as Res;
      if (r.ok) {
        setId(r.id); setVersion((v) => (v ?? 0) + 1); set("status", r.status);
        setToast(afterSave(board, r.id, r.status));
        if (!id) history.replaceState(null, "", `/admin/board/${board}/edit?id=${r.id}`);
      } else { setErrors(r.errors ?? {}); setMsg({ ok: false, text: r.message }); }
    });
  };
  const Err = ({ k }: { k: string }) => (errors[k] ? <p className="eu-err" role="alert">{errors[k]}</p> : null);

  return (
    <form className="post-form" onSubmit={(e) => e.preventDefault()}>
      <div className="adm-card">
      {board === "bulletin" ? (
        <><label>날짜 <span className="eu-req">(꼭 필요)</span><input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} aria-invalid={!!errors.date} /></label><Err k="date" /></>
      ) : (
        <><label>제목 <span className="eu-req">(꼭 필요)</span><input type="text" value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={80} aria-invalid={!!errors.title} /></label><Err k="title" /></>
      )}
      {isSermon && (
        <>
        <label>유튜브 주소 <span className="eu-req">(꼭 필요)</span><input type="url" inputMode="url" placeholder="https://youtu.be/…" value={sm.youtube} onChange={(e) => setSm((p) => ({ ...p, youtube: e.target.value }))} aria-invalid={!!errors.youtube} /></label><Err k="youtube" />
        {smVid && <img className="pf-sm-thumb" src={sermonThumb(smVid, "hq")} alt="" width={240} height={135} referrerPolicy="no-referrer" />}
        <label>날짜<input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} aria-invalid={!!errors.date} /></label><Err k="date" />
        <label>예배 구분 <span className="eu-req">(꼭 필요)</span>
          <select value={sm.service} onChange={(e) => setSm((p) => ({ ...p, service: e.target.value }))} aria-invalid={!!errors.service}>
            {(services ?? []).map((s) => <option key={s.slug} value={s.slug}>{s.label}</option>)}
          </select></label><Err k="service" />
        <div className="pf-field"><span className="pf-lab" id="pf-season-lab">절기구분 <span className="muted">(선택)</span></span>
          <ComboInput label="절기구분" value={sm.season ?? ""} onChange={(v) => setSm((p) => ({ ...p, season: v }))} options={seasons ?? []} maxLength={SEASON_MAX} placeholder="목록에서 고르거나 직접 입력" describedBy="pf-season-help" invalid={!!errors.season} /></div>
        <p id="pf-season-help" className="help">입력 칸이나 오른쪽 화살표를 누르면 절기 목록이 항상 전체로 나옵니다. 목록에 없는 절기는 직접 쓰면 되고, 한 번 쓴 절기는 다음부터 목록에 함께 나옵니다. 해당 없으면 비워 두세요.</p><Err k="season" />
        <label>본문(성경 구절, 예: 요 3:16-21)<input type="text" value={sm.scripture} onChange={(e) => setSm((p) => ({ ...p, scripture: e.target.value }))} maxLength={40} aria-invalid={!!errors.scripture} /></label><Err k="scripture" />
        <label>설교자<input type="text" value={sm.preacher} onChange={(e) => setSm((p) => ({ ...p, preacher: e.target.value }))} maxLength={20} aria-invalid={!!errors.preacher} /></label><Err k="preacher" />
        </>
      )}
      {board !== "bulletin" && !isSermon && (
        <>
        <label>날짜<input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} aria-invalid={!!errors.date} /></label><Err k="date" />
        <label>한 줄 소개(목록에 보임)<input type="text" value={f.summary} onChange={(e) => set("summary", e.target.value)} maxLength={120} /></label><Err k="summary" />
        <label>내용<textarea rows={10} value={f.body} onChange={(e) => set("body", e.target.value)} aria-describedby="pf-help" aria-invalid={!!errors.body} /></label>
        <p id="pf-help" className="help">굵게는 **글자**, 링크는 [글자](주소), 문단은 빈 줄로 나눕니다. ({f.body.length}/8000자)</p><Err k="body" />
        </>
      )}
      </div>

      {!isSermon && <fieldset>
        <legend>사진 ({f.images.length}/{maxImages}장)</legend>
        <p className="muted">{altRequired ? `사진마다 설명을 적어 주세요. 앞이 안 보이는 분께 읽어 드리는 글입니다. ${ALT_REQUIRED_NOTE}` : "올린 순서가 쪽 순서입니다."}</p>
        <label>{pdf ? `사진·PDF 올리기(여러 개 한 번에 가능. PDF는 쪽마다 사진으로 바뀌어 붙고, 원본은 저장하지 않습니다)` : "사진 올리기(여러 장 한 번에 가능)"}
          <input ref={fileRef} type="file" accept={pdf ? "image/*,application/pdf" : "image/*"} multiple onChange={(e) => addFiles(e.target.files)} disabled={!!up || f.images.length >= maxImages} />
        </label>
        {up && <p role="status">{up}</p>}
        <Err k="images" />
        <ol className="pf-images">
          {f.images.map((im, i) => (
            <li key={im.path}>
              <img src={im.path} alt="" width={96} height={72} />
              <div>
                <label>사진 {i + 1} 설명{altRequired && <span className="eu-req"> ({ALT_REQUIRED_NOTE})</span>}
                  <input type="text" value={im.alt} maxLength={150} onChange={(e) => setF((p) => ({ ...p, images: p.images.map((x, k) => (k === i ? { ...x, alt: e.target.value } : x)) }))} aria-invalid={!!errors[`images.${i}.alt`]} /></label>
                <Err k={`images.${i}.alt`} /><Err k={`images.${i}.path`} />
                <div className="pf-btns">
                  <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`사진 ${i + 1} 앞으로`}>↑ 앞으로</button>
                  <button type="button" onClick={() => move(i, 1)} disabled={i === f.images.length - 1} aria-label={`사진 ${i + 1} 뒤로`}>↓ 뒤로</button>
                  <button type="button" onClick={() => setF((p) => ({ ...p, images: p.images.filter((_, k) => k !== i) }))} aria-label={`사진 ${i + 1} 빼기`}>글에서 빼기</button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </fieldset>}

      {msg && !msg.ok && <p role="alert" className="eu-err">{msg.text}</p>}
      <div className="pf-actions">
        <button type="button" disabled={busy || !!up || !!toast} onClick={() => save("published")}>{buttons.publishLabel}</button>
        {buttons.showDraft && <button type="button" className="ghost" disabled={busy || !!up || !!toast} onClick={() => save("draft")}>임시저장(방문자에게 안 보임)</button>}
      </div>
      {toast && <Toast text={toast.text} href={toast.to ?? undefined} linkLabel="바로 가기" />}
    </form>
  );
}

export function DeletePostButton({ board, id, title }: { board: string; id: string; title: string }) {
  const [ask, setAsk] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  if (!ask) return <button type="button" className="pf-del" onClick={() => setAsk(true)} aria-label={`${title} 삭제`}>삭제</button>;
  return (
    <span className="eu-confirm" role="alertdialog" aria-label="글 삭제 확인">
      “{title}” 글을 삭제할까요? 방문자 화면에서 사라집니다.
      <button type="button" className="eu-danger" disabled={busy} onClick={() => start(async () => { const r = await deletePostAction(board, id); if (r.ok) location.reload(); else setErr(r.message); })}>삭제하기</button>
      <button type="button" onClick={() => setAsk(false)}>취소</button>
      {err && <span className="eu-err" role="alert"> {err}</span>}
    </span>
  );
}

/** 글 관리 목록의 "내리기": 게시된 글을 방문자에게 안 보이게(임시저장으로) 되돌린다. 글은 지워지지 않는다 */
export function UnpublishPostButton({ board, id, title }: { board: string; id: string; title: string }) {
  const [ask, setAsk] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, start] = useTransition();
  if (!ask) return <button type="button" className="btn ghost" onClick={() => setAsk(true)} aria-label={`${title} 방문자 화면에서 내리기`}>내리기</button>;
  return (
    <span className="eu-confirm" role="alertdialog" aria-label="글 내리기 확인">
      “{title}” 글을 방문자에게 안 보이게 내릴까요? 글은 지워지지 않고 임시저장으로 바뀝니다.
      <button type="button" className="eu-danger" disabled={busy} onClick={() => start(async () => { const r = await unpublishPostAction(board, id); if (r.ok) location.reload(); else setErr(r.message); })}>내리기</button>
      <button type="button" onClick={() => setAsk(false)}>취소</button>
      {err && <span className="eu-err" role="alert"> {err}</span>}
    </span>
  );
}
