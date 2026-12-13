"use client";
/** 패널의 입력 칸들. 항목 종류(글, 서식 글, 사진, 줄 목록…)마다 하나씩 */
import { useRef, useState } from "react";
import { LINK_OK } from "../../src/content/validate";
import type { FieldDef, FieldErrors } from "../../src/content/types";
import { prepareImage, uploadIcons, uploadImage, uploadVideo } from "./image-process";
import { appendSheetRows, sheetToTable } from "../../src/lib/sheet-paste";
import { SAMPLES } from "../../src/lib/sample-sheets";
import { SheetImport } from "./sheet-import";
import { FieldLabel } from "./field-icon";
import { ALT_REQUIRED_NOTE, isAltField } from "../../src/lib/alt-text";

/** 필수 칸 표시: 사진 설명 칸은 이유(시각장애인 안내)를 함께 보인다 */
function ReqMark({ name }: { name: string }) {
  return <span className="eu-req"> ({isAltField(name) ? ALT_REQUIRED_NOTE : "꼭 필요"})</span>;
}

export type Row = Record<string, unknown>;
type Ctx = { errors: FieldErrors; locate: (field?: string) => void };
const len = (s: unknown) => Array.from(typeof s === "string" ? s : "").length;
const str = (v: unknown) => (typeof v === "string" ? v : "");

/** 줄 하나(또는 설정 하나)의 항목들을 그린다. path = 오류 키 앞부분 */
export function FieldList({ fields, value, path, ctx, onChange }: { fields: FieldDef[]; value: Row; path: string; ctx: Ctx; onChange: (next: Row) => void }) {
  return (
    <>
      {fields.filter((f) => !(f.type === "text" && f.hidden)).map((f) => (
        <FieldInput key={f.name} f={f} value={value[f.name]} path={path} ctx={ctx} onChange={(v) => onChange({ ...value, [f.name]: v })} />
      ))}
    </>
  );
}

function Err({ id, msg }: { id: string; msg?: string }) {
  return msg ? <p className="eu-err" id={id} role="alert">{msg}</p> : null;
}

export function FieldInput({ f, value, path, ctx, onChange }: { f: FieldDef; value: unknown; path: string; ctx: Ctx; onChange: (v: unknown) => void }) {
  const key = `${path}${f.name}`;
  const id = `eu-${key.replace(/\./g, "-")}`;
  const error = ctx.errors[key];
  const focus = () => ctx.locate(path === "" ? f.name : path.split(".")[0]);
  switch (f.type) {
    case "toggle":
      return (
        <div className="eu-field">
          <label className="eu-check"><input type="checkbox" checked={f.defaultOn ? value !== false : value === true} onChange={(e) => onChange(e.target.checked)} onFocus={focus} /> <FieldLabel f={f} /></label>
          <Err id={`${id}-e`} msg={error} />
        </div>
      );
    case "select":
      return (
        <div className="eu-field">
          <label htmlFor={id} className="eu-label"><FieldLabel f={f} /></label>
          <select id={id} value={str(value)} onChange={(e) => onChange(e.target.value)} onFocus={focus}>
            <option value="">선택 안 함</option>
            {f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <Err id={`${id}-e`} msg={error} />
        </div>
      );
    case "color":
      return (
        <div className="eu-field">
          <label htmlFor={id} className="eu-label"><FieldLabel f={f} /></label>
          <div className="eu-row eu-color">
            <input id={id} type="color" value={str(value) || f.fallback} onChange={(e) => onChange(e.target.value)} onFocus={focus} />
            <code>{str(value) || "기본색"}</code>
            {str(value) && <button type="button" onClick={() => onChange("")}>기본색으로</button>}
          </div>
          <Err id={`${id}-e`} msg={error} />
        </div>
      );
    case "video":
      return <VideoInput id={id} f={f} value={typeof value === "string" ? value : ""} error={error} onChange={onChange} onFocus={focus} />;
    case "photos":
      return <PhotosInput id={id} f={f} value={Array.isArray(value) ? (value as Photo[]) : []} errors={ctx.errors} keyPath={key} onChange={onChange} onFocus={focus} />;
    case "image":
      return <ImageInput id={id} f={f} value={str(value)} error={error} onChange={onChange} onFocus={focus} />;
    case "richtext":
      return <RichInput id={id} f={f} value={str(value)} error={error} onChange={onChange} onFocus={focus} />;
    case "lines": {
      const arr = Array.isArray(value) ? (value as string[]) : [];
      return (
        <div className="eu-field">
          <label htmlFor={id} className="eu-label"><FieldLabel f={f} />{f.required && <ReqMark name={f.name} />}</label>
          <textarea id={id} rows={4} value={arr.join("\n")} onFocus={focus} onChange={(e) => onChange(e.target.value.split("\n"))} aria-invalid={!!error} aria-describedby={`${id}-e`} />
          <p className="eu-count">{arr.filter((x) => x.trim()).length}/{f.max}줄 · 한 줄에 하나씩 적습니다</p>
          <Err id={`${id}-e`} msg={error} />
        </div>
      );
    }
    case "table":
      return <TableInput id={id} f={f} value={value} error={error} onChange={onChange} onFocus={focus} />;
    case "rows":
      return <RowsInput id={id} f={f} rows={Array.isArray(value) ? (value as Row[]) : []} path={`${key}.`} ctx={ctx} onChange={onChange} />;
    default: {
      const n = len(value);
      const over = n > f.max;
      return (
        <div className="eu-field">
          <label htmlFor={id} className="eu-label"><FieldLabel f={f} />{f.required && <ReqMark name={f.name} />}</label>
          {f.type === "textarea" ? (
            <textarea id={id} rows={6} value={str(value)} onFocus={focus} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error || over} aria-describedby={`${id}-e`} />
          ) : (
            <input id={id} type="text" inputMode={f.type === "text" && f.digits ? "numeric" : undefined} value={str(value)} placeholder={f.placeholder} onFocus={focus} onChange={(e) => onChange(f.type === "text" && f.digits ? e.target.value.replace(/\D/g, "") : e.target.value)} aria-invalid={!!error || over} aria-describedby={`${id}-e`} />
          )}
          <p className={`eu-count${over ? " over" : ""}`}>{n}/{f.max}자</p>
          <Err id={`${id}-e`} msg={error} />
        </div>
      );
    }
  }
}

/** 굵게·링크·문단 서식 글 */
function RichInput({ id, f, value, error, onChange, onFocus }: { id: string; f: Extract<FieldDef, { type: "richtext" }>; value: string; error?: string; onChange: (v: string) => void; onFocus: () => void }) {
  const ta = useRef<HTMLTextAreaElement>(null);
  const [link, setLink] = useState<{ text: string; href: string; err?: string } | null>(null);
  const sel = () => { const e = ta.current!; return { a: e.selectionStart, b: e.selectionEnd }; };
  const put = (next: string, caret: number) => {
    onChange(next);
    requestAnimationFrame(() => { ta.current?.focus(); ta.current?.setSelectionRange(caret, caret); });
  };
  const bold = () => {
    const { a, b } = sel();
    const mid = value.slice(a, b);
    if (a === b) return put(value.slice(0, a) + "**굵은 글**" + value.slice(b), a + 2 + 4);
    if (mid.startsWith("**") && mid.endsWith("**") && mid.length > 4) return put(value.slice(0, a) + mid.slice(2, -2) + value.slice(b), a + mid.length - 4); // 한 번 더 누르면 해제
    put(value.slice(0, a) + `**${mid}**` + value.slice(b), b + 4);
  };
  const askLink = () => { const { a, b } = sel(); setLink({ text: value.slice(a, b), href: "https://" }); };
  const addLink = () => {
    if (!link) return;
    const text = link.text.trim();
    if (!text) return setLink({ ...link, err: "링크에 보일 글자를 입력해 주세요." });
    if (!LINK_OK.test(link.href.trim()) || link.href.trim() === "https://") return setLink({ ...link, err: "주소는 http://, https://, mailto:, tel: 또는 /로 시작해야 합니다." });
    const { a, b } = sel();
    const ins = `[${text.replace(/[\[\]\n]/g, " ")}](${link.href.trim()})`;
    setLink(null);
    put(value.slice(0, a) + ins + value.slice(b), a + ins.length);
  };
  const n = len(value);
  const over = n > f.max;
  return (
    <div className="eu-field">
      <label htmlFor={id} className="eu-label"><FieldLabel f={f} />{f.required && <ReqMark name={f.name} />}</label>
      <div className="eu-rt-tools">
        <button type="button" onClick={bold}><strong>굵게</strong></button>
        <button type="button" onClick={askLink}>링크 넣기</button>
        <span className="muted">빈 줄 = 새 문단</span>
      </div>
      {link && (
        <div className="eu-linkbox" role="group" aria-label="링크 넣기">
          <label>보일 글자<input type="text" value={link.text} onChange={(e) => setLink({ ...link, text: e.target.value, err: undefined })} /></label>
          <label>주소<input type="text" inputMode="url" value={link.href} onChange={(e) => setLink({ ...link, href: e.target.value, err: undefined })} /></label>
          {link.err && <p className="eu-err" role="alert">{link.err}</p>}
          <div className="eu-row"><button type="button" className="eu-pill" onClick={addLink}>넣기</button><button type="button" onClick={() => setLink(null)}>취소</button></div>
        </div>
      )}
      <textarea id={id} ref={ta} rows={8} value={value} onFocus={onFocus} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error || over} aria-describedby={`${id}-e`} />
      <p className={`eu-count${over ? " over" : ""}`}>{n}/{f.max}자</p>
      <Err id={`${id}-e`} msg={error} />
    </div>
  );
}

/** 사진 한 장: 고르기 → 브라우저에서 줄이기 → 올리기 → 경로 저장 */
function ImageInput({ id, f, value, error, onChange, onFocus }: { id: string; f: Extract<FieldDef, { type: "image" }>; value: string; error?: string; onChange: (v: string) => void; onFocus: () => void }) {
  const [state, setState] = useState<{ busy: boolean; err?: string; note?: string }>({ busy: false });
  const pick = async (file: File | undefined) => {
    if (!file) return;
    setState({ busy: true });
    try {
      const { blob } = await prepareImage(file, f.maxSide ?? 1600);
      const path = await uploadImage(blob);
      onChange(path);
      let note: string | undefined;
      if (f.icons) {
        // 아이콘을 못 만들어도 로고 올리기는 그대로 둔다
        try { note = (await uploadIcons(file, path)) ? "탭·설치 아이콘도 만들었습니다. 저장하면 적용됩니다." : "가로로 긴 로고는 탭·설치 아이콘에 쓰지 않고 십자가를 유지합니다. 정사각형에 가까운 로고를 권합니다."; }
        catch { note = "로고는 올렸지만 탭·설치 아이콘은 만들지 못했습니다. 로고를 다시 올려 주세요."; }
      }
      setState({ busy: false, note });
    } catch (e) {
      setState({ busy: false, err: e instanceof Error ? e.message : "사진을 올리지 못했습니다." });
    }
  };
  return (
    <div className="eu-field">
      <span className="eu-label" id={`${id}-l`}><FieldLabel f={f} /></span>
      {f.hint && <p className="muted eu-note eu-hint">{f.hint}</p>}
      {value ? <img className="eu-thumb" src={value} alt={`${f.label} 미리보기`} /> : <p className="muted eu-note">사진이 없습니다.</p>}
      <div className="eu-row">
        <label className={`eu-file${state.busy ? " busy" : ""}`}>
          {state.busy ? "올리는 중…" : value ? "사진 바꾸기" : "사진 고르기"}
          <input id={id} type="file" accept="image/*" disabled={state.busy} aria-labelledby={`${id}-l`} onFocus={onFocus}
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; pick(file); }} />
        </label>
        {value && <button type="button" disabled={state.busy} onClick={() => onChange("")}>사진 지우기</button>}
      </div>
      {state.note && <p className="muted eu-note" role="status">{state.note}</p>}
      <Err id={`${id}-e`} msg={state.err ?? error} />
    </div>
  );
}

const MAX_VIDEO_MB = 25;
/** 영상 파일 하나: MP4만, 25MB까지. 올리는 동안 진행률 */
function VideoInput({ id, f, value, error, onChange, onFocus }: { id: string; f: Extract<FieldDef, { type: "video" }>; value: string; error?: string; onChange: (v: string) => void; onFocus: () => void }) {
  const [st, setSt] = useState<{ pct: number | null; err?: string }>({ pct: null });
  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.mp4$/i.test(file.name) && file.type !== "video/mp4") { setSt({ pct: null, err: "MP4 영상 파일만 올릴 수 있습니다." }); return; }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) { setSt({ pct: null, err: `영상이 너무 큽니다(${(file.size / 1024 / 1024).toFixed(1)}MB). ${MAX_VIDEO_MB}MB 이하로 줄여서 올려 주세요.` }); return; }
    setSt({ pct: 0 });
    try { onChange(await uploadVideo(file, (pct) => setSt({ pct }))); setSt({ pct: null }); }
    catch (e) { setSt({ pct: null, err: e instanceof Error ? e.message : "영상을 올리지 못했습니다." }); }
  };
  const busy = st.pct !== null;
  return (
    <div className="eu-field">
      <span className="eu-label" id={`${id}-l`}><FieldLabel f={f} /></span>
      {value ? <video className="eu-thumb" src={value} controls preload="metadata" muted playsInline /> : <p className="muted eu-note">올린 영상이 없습니다.</p>}
      <div className="eu-row">
        <label className={`eu-file${busy ? " busy" : ""}`}>
          {busy ? `올리는 중… ${st.pct}%` : value ? "영상 바꾸기" : "MP4 영상 고르기"}
          <input id={id} type="file" accept="video/mp4,.mp4" disabled={busy} aria-labelledby={`${id}-l`} onFocus={onFocus}
            onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; pick(file); }} />
        </label>
        {value && <button type="button" disabled={busy} onClick={() => onChange("")}>영상 지우기</button>}
      </div>
      {st.err && <p className="eu-err" role="alert">{st.err}</p>}
      <Err id={`${id}-e`} msg={error} />
    </div>
  );
}

type Photo = { image: string; alt?: string };

/** 사진 여러 장: 한 번에 골라서(최대 남은 장수만큼) 차례로 줄여 올리고, 장마다 순서 이동·삭제·설명(선택) */
function PhotosInput({ id, f, value, errors, keyPath, onChange, onFocus }: { id: string; f: Extract<FieldDef, { type: "photos" }>; value: Photo[]; errors: FieldErrors; keyPath: string; onChange: (v: Photo[]) => void; onFocus: () => void }) {
  const [up, setUp] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const room = f.max - value.length;
  const pick = async (files: FileList | null) => {
    const all = Array.from(files ?? []);
    if (!all.length) return;
    const list = all.slice(0, Math.max(0, room));
    const skipped = all.length - list.length;
    const added: Photo[] = [];
    const failed: string[] = [];
    setMsg(null);
    for (let i = 0; i < list.length; i++) {
      setUp(`사진 올리는 중 (${i + 1}/${list.length})`);
      try {
        const { blob } = await prepareImage(list[i], f.maxSide ?? 1600);
        added.push({ image: await uploadImage(blob) });
      } catch (e) {
        failed.push(`${list[i].name}: ${e instanceof Error ? e.message : "올리지 못했습니다."}`);
      }
    }
    setUp(null);
    // 같은 사진(같은 내용이면 같은 주소)은 한 번만 넣는다
    const merged = [...value, ...added.filter((a) => !value.some((v) => v.image === a.image))];
    if (added.length) onChange(merged);
    const notes = [failed.length ? `올리지 못한 사진 ${failed.length}장 — ${failed.join(" / ")}` : null, skipped > 0 ? `사진은 ${f.max}장까지라서 ${skipped}장은 올리지 않았습니다.` : null].filter(Boolean);
    setMsg(notes.length ? notes.join(" ") : added.length ? `${added.length}장을 올렸습니다. 저장하면 방문자에게 보입니다.` : null);
  };
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= value.length) return; const n = value.slice(); [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const setAlt = (i: number, alt: string) => onChange(value.map((p, k) => (k === i ? { ...p, alt } : p)));
  return (
    <div className="eu-field eu-photos">
      <span className="eu-label" id={`${id}-l`}><FieldLabel f={f} /> <span className="eu-req">({value.length}/{f.max}장)</span></span>
      <div className="eu-row">
        <label className={`eu-file${up || room <= 0 ? " busy" : ""}`}>
          {up ?? (room <= 0 ? `${f.max}장을 모두 올렸습니다` : "+ 사진 여러 장 고르기")}
          <input id={id} type="file" accept="image/*" multiple disabled={!!up || room <= 0} aria-labelledby={`${id}-l`} onFocus={onFocus}
            onChange={(e) => { const files = e.target.files; pick(files).finally(() => { e.target.value = ""; }); }} />
        </label>
        {value.length > 0 && <button type="button" disabled={!!up} onClick={() => { if (window.confirm("올린 사진을 모두 지울까요?")) onChange([]); }}>모두 지우기</button>}
      </div>
      <p className="muted eu-note">한 번에 {Math.min(room, f.max)}장까지 고를 수 있습니다. 올린 뒤 ↑ ↓ 로 순서를 바꾸고, 필요한 사진만 설명을 적어 주세요.</p>
      {msg && <p className="muted eu-note" role="status">{msg}</p>}
      <ol className="eu-photo-list">
        {value.map((p, i) => (
          <li key={p.image}>
            <img src={p.image} alt={`${i + 1}번째 사진 미리보기`} />
            <div className="eu-photo-body">
              <input type="text" aria-label={`${i + 1}번째 사진 설명(선택)`} placeholder="사진 설명(선택)" maxLength={100} value={p.alt ?? ""} onChange={(e) => setAlt(i, e.target.value)} />
              {errors[`${keyPath}.${i}.alt`] && <p className="eu-err" role="alert">{errors[`${keyPath}.${i}.alt`]}</p>}
              <span className="eu-photo-tools">
                <span className="muted">{i + 1}번</span>
                <button type="button" aria-label={`${i + 1}번째 사진 앞으로`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button type="button" aria-label={`${i + 1}번째 사진 뒤로`} disabled={i === value.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button type="button" className="eu-del" onClick={() => onChange(value.filter((_, k) => k !== i))}>삭제</button>
              </span>
            </div>
          </li>
        ))}
      </ol>
      <Err id={`${id}-e`} msg={errors[keyPath]} />
    </div>
  );
}

/** 줄 목록: 줄 추가·삭제(확인)·위아래 이동, 줄마다 같은 입력 칸들 */
export function RowsInput({ id, f, rows, path, ctx, onChange }: { id: string; f: { label: string; of: FieldDef[]; max: number; summary?: string; addLabel?: string }; rows: Row[]; path: string; ctx: Ctx; onChange: (v: Row[]) => void }) {
  const [open, setOpen] = useState<number | null>(rows.length > 6 ? null : 0);
  const [askDel, setAskDel] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const set = (next: Row[], focusIdx?: number) => { onChange(next); if (focusIdx !== undefined) setOpen(focusIdx); setAskDel(null); };
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= rows.length) return; const n = rows.slice(); [n[i], n[j]] = [n[j], n[i]]; set(n, j); };
  const title = (r: Row, i: number) => str(r[f.summary ?? ""]) || `${i + 1}번째 줄`;
  const rowHasError = (i: number) => Object.keys(ctx.errors).some((k) => k.startsWith(`${path}${i}.`));
  return (
    <div className="eu-rows" role="group" aria-labelledby={`${id}-l`}>
      <span className="eu-label" id={`${id}-l`}><FieldLabel f={{ label: f.label, type: "rows" }} /> <span className="eu-req">({rows.length}줄)</span></span>
      <Err id={`${id}-e`} msg={ctx.errors[path.replace(/\.$/, "")] ?? ctx.errors["_"]} />
      {rows.length > 12 && (
        <label className="eu-find">줄 찾기(제목에 들어 있는 글자)
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 1995" />
        </label>
      )}
      {q.trim() && <p className="muted eu-note" role="status">“{q.trim()}”가 들어 있는 줄 {rows.filter((r, i) => title(r, i).includes(q.trim())).length}개를 보여 줍니다.</p>}
      {rows.map((r, i) => (
        <div key={i} hidden={!!q.trim() && !title(r, i).includes(q.trim())} className={`eu-row-card${rowHasError(i) ? " has-err" : ""}`}>
          <div className="eu-row-head">
            <button type="button" className="eu-row-title" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              {open === i ? "▾" : "▸"} {title(r, i)}{rowHasError(i) && " ⚠"}
            </button>
            <button type="button" aria-label={`${title(r, i)} 위로`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
            <button type="button" aria-label={`${title(r, i)} 아래로`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}>↓</button>
            <button type="button" className="eu-del" onClick={() => setAskDel(askDel === i ? null : i)}>삭제</button>
          </div>
          {askDel === i && (
            <div className="eu-confirm" role="alertdialog" aria-label="줄 삭제 확인">
              <span>“{title(r, i)}” 줄을 지울까요?</span>
              <button type="button" className="eu-danger" onClick={() => { const n = rows.filter((_, k) => k !== i); set(n, n.length ? Math.min(i, n.length - 1) : undefined); if (!n.length) setOpen(null); }}>지우기</button>
              <button type="button" onClick={() => setAskDel(null)}>취소</button>
            </div>
          )}
          {open === i && (
            <div className="eu-row-body">
              <FieldList fields={f.of} value={r} path={`${path}${i}.`} ctx={{ ...ctx, locate: () => ctx.locate() }} onChange={(next) => set(rows.map((x, k) => (k === i ? next : x)), i)} />
            </div>
          )}
        </div>
      ))}
      <button type="button" className="eu-add" disabled={rows.length >= f.max} onClick={() => set([...rows, {}], rows.length)}>+ {f.addLabel ?? "줄 추가"}</button>
    </div>
  );
}

type TableValue = { head: string[]; rows: string[][] };

/** 간단한 표: 맨 윗줄(제목) + 줄들. 열·줄 추가/삭제, 줄 위아래 이동 */
function TableInput({ id, f, value, error, onChange, onFocus }: { id: string; f: Extract<FieldDef, { type: "table" }>; value: unknown; error?: string; onChange: (v: TableValue | undefined) => void; onFocus: () => void }) {
  const v = value && typeof value === "object" && Array.isArray((value as TableValue).head) ? (value as TableValue) : null;
  const [askDel, setAskDel] = useState<number | null>(null);
  if (!v) {
    return (
      <div className="eu-field">
        <span className="eu-label"><FieldLabel f={f} /></span>
        <p className="muted eu-note">표가 없습니다.</p>
        <button type="button" className="eu-add" onClick={() => onChange({ head: ["구분", "내용"], rows: [["", ""]] })}>+ 표 만들기</button>
        <SheetPaste f={f} cur={null} onApply={onChange} />
      </div>
    );
  }
  const cell = (r: string[], i: number) => r[i] ?? "";
  const setHead = (i: number, x: string) => onChange({ ...v, head: v.head.map((h, k) => (k === i ? x : h)) });
  const setCell = (ri: number, ci: number, x: string) => onChange({ ...v, rows: v.rows.map((r, k) => (k === ri ? v.head.map((_, c) => (c === ci ? x : cell(r, c))) : r)) });
  const addCol = () => onChange({ head: [...v.head, ""], rows: v.rows.map((r) => [...v.head.map((_, c) => cell(r, c)), ""]) });
  const delCol = (c: number) => onChange({ head: v.head.filter((_, k) => k !== c), rows: v.rows.map((r) => v.head.map((_, k) => cell(r, k)).filter((_, k) => k !== c)) });
  const moveRow = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= v.rows.length) return; const n = v.rows.slice(); [n[i], n[j]] = [n[j], n[i]]; onChange({ ...v, rows: n }); };
  return (
    <div className="eu-field eu-table" role="group" aria-labelledby={`${id}-l`}>
      <span className="eu-label" id={`${id}-l`}><FieldLabel f={f} /></span>
      <p className="muted eu-note">맨 윗줄은 제목입니다.</p>
      <SheetPaste f={f} cur={v} onApply={onChange} />
      <div className="eu-table-head">
        {v.head.map((h, c) => (
          <div key={c} className="eu-cell">
            <input type="text" aria-label={`${c + 1}번째 열 제목`} value={h} onFocus={onFocus} onChange={(e) => setHead(c, e.target.value)} />
            <button type="button" aria-label={`${c + 1}번째 열 지우기`} disabled={v.head.length <= 1} onClick={() => delCol(c)}>열 지우기</button>
          </div>
        ))}
        <button type="button" disabled={v.head.length >= f.maxCols} onClick={addCol}>+ 열 추가</button>
      </div>
      {v.rows.map((r, ri) => (
        <div key={ri} className="eu-row-card">
          <div className="eu-row-head">
            <strong className="eu-row-title">{ri + 1}번째 줄</strong>
            <button type="button" aria-label={`${ri + 1}번째 줄 위로`} disabled={ri === 0} onClick={() => moveRow(ri, -1)}>↑</button>
            <button type="button" aria-label={`${ri + 1}번째 줄 아래로`} disabled={ri === v.rows.length - 1} onClick={() => moveRow(ri, 1)}>↓</button>
            <button type="button" className="eu-del" onClick={() => setAskDel(askDel === ri ? null : ri)}>삭제</button>
          </div>
          {askDel === ri && (
            <div className="eu-confirm" role="alertdialog" aria-label="줄 삭제 확인">
              <span>{ri + 1}번째 줄을 지울까요?</span>
              <button type="button" className="eu-danger" onClick={() => { onChange({ ...v, rows: v.rows.filter((_, k) => k !== ri) }); setAskDel(null); }}>지우기</button>
              <button type="button" onClick={() => setAskDel(null)}>취소</button>
            </div>
          )}
          <div className="eu-row-body">
            {v.head.map((h, c) => (
              <label key={c} className="eu-label">{h || `${c + 1}번째 열`}
                <input type="text" value={cell(r, c)} onFocus={onFocus} onChange={(e) => setCell(ri, c, e.target.value)} />
              </label>
            ))}
          </div>
        </div>
      ))}
      <button type="button" className="eu-add" disabled={v.rows.length >= f.maxRows} onClick={() => onChange({ ...v, rows: [...v.rows, v.head.map(() => "")] })}>+ 줄 추가</button>
      <button type="button" className="eu-add" onClick={() => onChange(undefined)}>표 전체 지우기</button>
      <Err id={`${id}-e`} msg={error} />
    </div>
  );
}

/** 엑셀·구글 시트에서 복사한 표를 붙여넣어 채운다(샘플 파일 탭 포함). 결과는 아래 입력칸에서 확인하고 고친 뒤 저장한다 */
function SheetPaste({ f, cur, onApply }: { f: Extract<FieldDef, { type: "table" }>; cur: TableValue | null; onApply: (t: TableValue) => void }) {
  const lim = { maxCols: f.maxCols, maxRows: f.maxRows, maxCell: f.maxCell };
  return (
    <SheetImport
      guide="엑셀(또는 구글 시트)에서 맨 윗줄(제목)부터 표를 드래그해 복사(Ctrl+C / ⌘C)한 뒤 붙여넣습니다. '순서' 열은 자동으로 매겨지니 있어도 됩니다."
      sample={SAMPLES[f.sample ?? "table"]}
      canAppend={cur !== null}
      defaultMode="replace"
      apply={(text, mode) => {
        const r = mode === "append" && cur ? appendSheetRows(cur, text, lim) : sheetToTable(text, lim);
        if (!r.ok) return r;
        onApply(r.table);
        return { ok: true, message: `${r.table.rows.length}줄이 표에 들어갔습니다. 아래에서 확인하고 저장해 주세요.` };
      }}
    />
  );
}
