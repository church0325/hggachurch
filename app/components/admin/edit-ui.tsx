"use client";
/**
 * "페이지 수정" 패널 (docs/08 §2).
 * - 항목을 고치면 0.7초 멈춘 뒤 서버 초안으로 저장하고 화면을 다시 그린다(방문자에게는 안 보임).
 * - 실행 취소/다시 실행 최대 20단계, 저장 때는 바뀐 항목을 보여 주고 확인.
 */
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { changesAction, discardAction, listRevisionsAction, loadPanelAction, publishAction, restoreRevisionAction, saveDraftAction, setEditModeAction, type PanelData } from "../../src/content/actions";
import type { Change } from "../../src/content/diff";
import type { ContentValue, FieldErrors } from "../../src/content/types";
import { FieldList, RowsInput, type Row } from "./fields";
import { HistoryPaste } from "./history-paste";

type Values = Record<string, ContentValue>;
const DEBOUNCE_MS = 700;
const HISTORY_MAX = 20;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function preview(v: unknown): string {
  const s = JSON.stringify(v ?? "");
  const texts = [...s.matchAll(/[:\[,]"([^"\\]{2,})"/g)].map((m) => m[1]).filter((t) => !t.startsWith("/media/"));
  return (texts.slice(0, 3).join(" · ") || "(내용 없음)").slice(0, 70);
}

/** 저장한 적 있는 이전 버전(최근 20개)을 초안으로 불러온다. 불러온 뒤 화면을 보고 저장해야 적용된다 */
function Revisions({ itemKey, onRestored }: { itemKey: string; onRestored: () => Promise<void> }) {
  const [list, setList] = useState<{ id: string; createdAt: string; value: unknown }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const toggle = async () => { setNote(null); setList(list ? null : await listRevisionsAction(itemKey)); };
  const restore = async (id: string) => {
    setBusy(true);
    const r = await restoreRevisionAction(itemKey, id);
    if (r.ok) { setList(null); await onRestored(); setNote("이전 버전을 화면에 불러왔습니다. 확인한 뒤 위쪽 '저장'을 눌러야 방문자에게 적용됩니다."); }
    else setNote(r.message);
    setBusy(false);
  };
  return (
    <div className="eu-rev">
      <button type="button" className="eu-add" aria-expanded={!!list} onClick={toggle}>{list ? "이전 버전 닫기" : "이전 버전 보기"}</button>
      {note && <p role="status" className="eu-msg ok">{note}</p>}
      {list && (list.length === 0 ? <p className="muted">저장한 이전 버전이 아직 없습니다.</p> : (
        <ol className="eu-rev-list">
          {list.map((r) => (
            <li key={r.id}>
              <span className="muted">{new Date(r.createdAt).toLocaleString("ko-KR")}</span>
              <span>{preview(r.value)}</span>
              <button type="button" disabled={busy} onClick={() => restore(r.id)}>이 버전 불러오기</button>
            </li>
          ))}
        </ol>
      ))}
    </div>
  );
}

export function EditUi({ editing }: { editing: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const hidden = pathname.startsWith("/admin") && pathname !== "/admin/settings"; // 관리자 화면에서는 버튼을 숨김(설정 화면 제외)

  const [panel, setPanel] = useState<PanelData | null>(null);
  const [open, setOpen] = useState(false);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Record<string, FieldErrors>>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "bad"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [changes, setChanges] = useState<Change[] | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [, rerender] = useState(0);

  // 입력 중 최신 값·버전·되돌리기 이력은 타이머 안에서도 최신이어야 해서 ref로 둔다
  const valuesRef = useRef<Values>({});
  const versions = useRef<Record<string, number>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const burstBase = useRef<Values | null>(null);
  const past = useRef<Values[]>([]);
  const future = useRef<Values[]>([]);
  const saving = useRef(Promise.resolve());
  const barRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const d = await loadPanelAction(pathname);
    setPanel(d);
    if (!d) return;
    const v: Values = {};
    for (const it of d.items) {
      v[it.key] = it.value;
      versions.current[it.key] = it.version;
    }
    valuesRef.current = v;
    setValues(v);
    // 처음에는 모두 닫아 둔다(이미 열어 둔 항목이 이 화면에 있으면 그대로 둔다)
    setOpenKey((k) => (k && d.items.some((i) => i.key === k) ? k : null));
  }, [pathname]);

  // 쪽을 옮기면 새로 불러오고 이력은 비운다
  useEffect(() => {
    if (hidden || !editing) return;
    past.current = []; future.current = []; burstBase.current = null;
    load();
  }, [pathname, editing, hidden, load]);

  // 편집 띠가 두 줄로 늘어나도 사이트 머리글이 띠 밑에 가려지지 않게 높이를 알려 준다
  useEffect(() => {
    const el = barRef.current;
    const root = document.documentElement;
    if (!el || !editing || hidden) { root.style.removeProperty("--eu-bar-h"); return; }
    const set = () => root.style.setProperty("--eu-bar-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => { ro.disconnect(); root.style.removeProperty("--eu-bar-h"); };
  }, [editing, hidden]);

  // 패널이 열려 있는 동안 본문이 가려지지 않게 여백을 준다
  useEffect(() => {
    document.body.classList.toggle("eu-open", open && editing);
    return () => document.body.classList.remove("eu-open");
  }, [open, editing]);

  const total = (panel?.pageDrafts ?? 0) + (panel?.otherDrafts ?? 0);
  const pending = () => Object.keys(timers.current).length > 0;
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (total > 0 || pending()) { e.preventDefault(); e.returnValue = ""; } };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  });

  const refreshAll = async () => { await load(); router.refresh(); };

  /** 한 항목을 서버 초안으로 저장(저장 요청은 한 줄로 이어서 보내 순서가 뒤바뀌지 않게 한다) */
  const commit = (key: string, base: Values | null) => {
    const task = saving.current.then(async () => {
      const r = await saveDraftAction(key, valuesRef.current[key], versions.current[key] ?? 0);
      if (r.ok) {
        versions.current[key] = r.version;
        setErrors((e) => { const n = { ...e }; delete n[key]; return n; });
        setMsg(null);
        if (base) { past.current = [...past.current.slice(-(HISTORY_MAX - 1)), base]; future.current = []; }
        const d = await loadPanelAction(pathname);
        if (d) setPanel((p) => (p ? { ...p, pageDrafts: d.pageDrafts, otherDrafts: d.otherDrafts } : d));
        router.refresh();
      } else if (r.code === "invalid") {
        setErrors((e) => ({ ...e, [key]: r.errors ?? {} }));
        setMsg({ kind: "bad", text: "입력 내용을 확인해 주세요. 고치기 전까지 화면에는 반영되지 않습니다." });
      } else {
        setMsg({ kind: "bad", text: r.message });
      }
      rerender((n) => n + 1);
    });
    saving.current = task.catch(() => {});
    return task;
  };

  const onChange = (key: string, next: ContentValue) => {
    if (!burstBase.current) burstBase.current = structuredClone(valuesRef.current);
    valuesRef.current = { ...valuesRef.current, [key]: next };
    setValues(valuesRef.current);
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => {
      delete timers.current[key];
      const base = burstBase.current;
      if (!pending()) burstBase.current = null;
      commit(key, base);
    }, DEBOUNCE_MS);
    rerender((n) => n + 1);
  };

  const flush = async () => {
    const keys = Object.keys(timers.current);
    keys.forEach((k) => { clearTimeout(timers.current[k]); delete timers.current[k]; });
    const base = burstBase.current;
    burstBase.current = null;
    for (const k of keys) await commit(k, base);
    await saving.current;
  };

  const restoreTo = async (target: Values) => {
    setBusy(true);
    for (const key of Object.keys(target)) {
      if (same(target[key], valuesRef.current[key])) continue;
      valuesRef.current = { ...valuesRef.current, [key]: target[key] };
      await commit(key, null);
    }
    setValues(valuesRef.current);
    setBusy(false);
  };
  const undo = async () => {
    await flush();
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(structuredClone(valuesRef.current));
    await restoreTo(prev);
  };
  const redo = async () => {
    await flush();
    const next = future.current.pop();
    if (!next) return;
    past.current.push(structuredClone(valuesRef.current));
    await restoreTo(next);
  };

  const start = async () => {
    setBusy(true);
    await setEditModeAction(true);
    router.refresh();
    setOpen(true);
    setBusy(false);
  };
  const stop = async () => {
    clearHl();
    await flush();
    await setEditModeAction(false);
    setOpen(false);
    router.refresh();
  };

  const askSave = async () => {
    await flush();
    const c = await changesAction(pathname);
    if (c.length === 0) { setMsg({ kind: "ok", text: "이 화면에는 저장할 변경이 없습니다." }); return; }
    setChanges(c);
  };
  const doSave = async () => {
    setBusy(true);
    const r = await publishAction(pathname);
    setChanges(null);
    setBusy(false);
    if (r.ok) {
      past.current = []; future.current = [];
      clearHl();
      setMsg({ kind: "ok", text: "저장했습니다. 이제 방문자에게 보입니다." });
      await refreshAll();
      // 지금 보고 있던 부서를 지웠다면 그 묶음의 첫 화면으로 보낸다
      const grp = r.keys.map((k) => /^setting:subpages:(.+)$/.exec(k)?.[1]).find((g) => g && pathname.startsWith(`/${g}/`));
      if (grp) { const here = await fetch(pathname, { cache: "no-store" }).catch(() => null); if (here?.status === 404) router.replace(`/${grp}`); }
    } else setMsg({ kind: "bad", text: r.message });
  };
  const doDiscard = async () => {
    await flush();
    setBusy(true);
    await discardAction(pathname);
    setConfirmDiscard(false);
    clearHl();
    past.current = []; future.current = [];
    setMsg({ kind: "ok", text: "변경을 버렸습니다. 저장된 내용으로 돌아갔습니다." });
    setBusy(false);
    await refreshAll();
  };

  /**
   * 황색 테두리: 패널에서 고른 칸이 화면에서 보이는 영역에 테두리를 두고, 수정을 마칠 때(저장·버리기·수정 끝내기·항목 접기)까지 남긴다.
   * 화면이 다시 그려져도(초안 저장 뒤 새로 고침) 같은 영역에 다시 입힌다. 한 영역이 여러 칸을 보여 줄 때는 data-edit-field="a b" 처럼 이름을 공백으로 나눠 적는다.
   */
  const hl = useRef<{ key: string; field?: string } | null>(null);
  const targetOf = (t: { key: string; field?: string } | null): Element | null => {
    if (!t) return null;
    const root = document.querySelector(`[data-edit="${t.key}"]`);
    return (t.field && root?.querySelector(`[data-edit-field~="${t.field}"]`)) || root;
  };
  const paint = useCallback(() => {
    const el = editing && !hidden ? targetOf(hl.current) : null;
    document.querySelectorAll(".eu-hl").forEach((x) => { if (x !== el) x.classList.remove("eu-hl"); });
    if (el && !el.classList.contains("eu-hl")) el.classList.add("eu-hl");
  }, [editing, hidden]);
  const clearHl = useCallback(() => { hl.current = null; paint(); }, [paint]);
  useEffect(() => {
    paint();
    if (!editing || hidden) return;
    let raf = 0;
    const again = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); };
    const mo = new MutationObserver(again);
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
    return () => { mo.disconnect(); cancelAnimationFrame(raf); };
  }, [editing, hidden, paint]);
  useEffect(() => { clearHl(); }, [pathname, clearHl]); // 다른 화면으로 가면 테두리를 지운다

  /** 패널 항목 → 화면의 해당 위치로 이동·테두리 표시 */
  const locate = (key: string, field?: string) => {
    hl.current = { key, field };
    const el = targetOf(hl.current);
    if (!el) { paint(); return; }
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const r = el.getBoundingClientRect();
    const barH = document.querySelector(".eu-bar")?.getBoundingClientRect().height ?? 0;
    const headH = document.querySelector(".site-header")?.getBoundingClientRect().height ?? 0;
    // 휴대폰: 시트 위쪽 보이는 칸의 맨 위에 맞춘다 / PC: 화면 가운데
    const top = window.innerWidth < 900 ? r.top + window.scrollY - barH - headH - 12 : r.top + window.scrollY - window.innerHeight / 2 + r.height / 2;
    window.scrollTo({ top, behavior: calm ? "auto" : "smooth" });
    paint();
  };

  if (hidden) return null;

  if (!editing) {
    return (
      <button type="button" className="eu-fab" onClick={start} disabled={busy}>
        ✎ 페이지 수정
      </button>
    );
  }

  const unsaved = panel?.pageDrafts ?? 0;
  const other = panel?.otherDrafts ?? 0;
  return (
    <>
      <div className="eu-bar" role="status" ref={barRef}>
        <strong>편집 보기</strong>
        <span>
          {unsaved > 0 ? `저장하지 않은 변경 ${unsaved}건 — 저장해야 방문자에게 보입니다.` : "이 화면은 방문자가 보는 화면과 같습니다."}
          {other > 0 && ` (다른 화면 ${other}건)`}
        </span>
        <span className="eu-bar-btns">
          <button type="button" onClick={askSave} disabled={busy || unsaved === 0} className="eu-primary">저장</button>
          <button type="button" onClick={() => setConfirmDiscard(true)} disabled={busy || unsaved === 0}>변경 버리기</button>
          <button type="button" onClick={stop} disabled={busy}>편집 끝내기</button>
        </span>
      </div>

      {!open && <button type="button" className="eu-fab" onClick={() => setOpen(true)}>✎ 페이지 수정</button>}

      {open && (
        <aside className="eu-panel" role="complementary" aria-label="페이지 수정">
          <header>
            <h2>페이지 수정</h2>
            <div className="eu-tools">
              <button type="button" onClick={undo} disabled={busy || (past.current.length === 0 && !pending())}>↶ 실행 취소</button>
              <button type="button" onClick={redo} disabled={busy || future.current.length === 0}>↷ 다시 실행</button>
              <button type="button" onClick={() => setOpen(false)}>화면 보기</button>
            </div>
          </header>
          <div aria-live="polite">{msg && <p className={`eu-msg ${msg.kind}`}>{msg.text}</p>}</div>
          <div className="eu-body">
            {panel && panel.items.length === 0 && <p className="muted">이 화면에는 아직 수정할 항목이 없습니다.</p>}
            {panel?.items.map((it) => (
              <section key={it.key} className="eu-item">
                <button type="button" className="eu-head" aria-expanded={openKey === it.key} onClick={() => { const closing = openKey === it.key; setOpenKey(closing ? null : it.key); if (closing) clearHl(); else locate(it.key); }}>
                  <span>{it.label}</span><span aria-hidden>{openKey === it.key ? "▲" : "▼"}</span>
                </button>
                {openKey === it.key && (
                  <div className="eu-fields">
                    {it.kind === "list" ? (
                      <>
                      {it.paste === "history" && <HistoryPaste rows={Array.isArray(values[it.key]) ? (values[it.key] as Row[]) : []} maxYears={it.maxRows ?? 100} onChange={(rows) => onChange(it.key, rows)} />}
                      <RowsInput id={`eu-${it.key.replace(/\W/g, "-")}`} f={{ label: it.label, of: it.fields, max: it.maxRows ?? 100, summary: it.summary ?? it.fields.find((f) => f.type === "text")?.name, addLabel: "줄 추가" }}
                        rows={Array.isArray(values[it.key]) ? (values[it.key] as Row[]) : []} path="" ctx={{ errors: errors[it.key] ?? {}, locate: () => locate(it.key) }}
                        onChange={(rows) => onChange(it.key, rows)} />
                      </>
                    ) : (
                      <FieldList fields={it.fields} value={(values[it.key] ?? {}) as Row} path="" ctx={{ errors: errors[it.key] ?? {}, locate: (field) => locate(it.key, field) }}
                        onChange={(next) => onChange(it.key, next)} />
                    )}
                    <Revisions itemKey={it.key} onRestored={refreshAll} />
                  </div>
                )}
              </section>
            ))}
          </div>
        </aside>
      )}

      {changes && (
        <div className="eu-dialog" role="dialog" aria-modal="true" aria-label="저장 확인">
          <div className="eu-card">
            <h2>이렇게 저장합니다</h2>
            <ul>{changes.map((c, i) => <li key={i}><strong>{c.label}</strong><br /><span className="eu-before">{c.before}</span><br /><span className="eu-after">→ {c.after}</span></li>)}</ul>
            <p>저장하면 방문자에게 바로 보입니다. (저장한 뒤에도 이전 버전으로 되돌릴 수 있습니다.)</p>
            <div className="eu-row"><button type="button" className="eu-primary" onClick={doSave} disabled={busy}>저장하기</button><button type="button" onClick={() => setChanges(null)}>계속 수정</button></div>
          </div>
        </div>
      )}
      {confirmDiscard && (
        <div className="eu-dialog" role="dialog" aria-modal="true" aria-label="변경 버리기 확인">
          <div className="eu-card">
            <h2>변경을 버릴까요?</h2>
            <p>이 화면에서 저장하지 않은 변경 {unsaved}건이 모두 사라지고 저장된 내용으로 돌아갑니다.</p>
            <div className="eu-row"><button type="button" className="eu-danger" onClick={doDiscard} disabled={busy}>버리기</button><button type="button" onClick={() => setConfirmDiscard(false)}>계속 수정</button></div>
          </div>
        </div>
      )}
    </>
  );
}
