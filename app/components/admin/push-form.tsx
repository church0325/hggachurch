"use client";
import { useState } from "react";
import { continuePushAction, startPushAction, type SendState } from "../../app/admin/push/actions";

/** 알림 보내기: 확인 단계 → 묶음씩 보내며 진행 표시 */
export function PushForm({ subscribers }: { subscribers: number }) {
  const [f, setF] = useState({ title: "", body: "", url: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<SendState | null>(null);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));
  const Err = ({ k }: { k: string }) => (errors[k] ? <p className="eu-err" role="alert">{errors[k]}</p> : null);

  const send = async () => {
    setBusy(true); setConfirm(false); setErrors({});
    let r = await startPushAction(f);
    setState(r);
    while (r.ok && !r.done) { r = await continuePushAction(r.id); setState(r); }
    if (!r.ok && r.errors) setErrors(r.errors);
    if (r.ok) setF({ title: "", body: "", url: "" });
    setBusy(false);
    if (r.ok) setTimeout(() => location.reload(), 1500);
  };

  return (
    <form className="post-form" onSubmit={(e) => e.preventDefault()}>
      <p className="adm-count">알림을 신청한 기기 <strong>{subscribers}대</strong></p>
      <label>제목 <span className="eu-req">(꼭 필요, 40자까지)</span><input type="text" value={f.title} maxLength={40} onChange={(e) => set("title", e.target.value)} aria-invalid={!!errors.title} /></label><Err k="title" />
      <label>내용 <span className="eu-req">(꼭 필요, 120자까지)</span><textarea rows={3} value={f.body} maxLength={120} onChange={(e) => set("body", e.target.value)} aria-invalid={!!errors.body} /></label><Err k="body" />
      <label>눌렀을 때 열 화면(선택, 예: /news)<input type="text" value={f.url} onChange={(e) => set("url", e.target.value)} placeholder="/" aria-invalid={!!errors.url} /></label><Err k="url" />
      {state && !state.ok && <p role="alert" className="eu-err">{state.message}</p>}
      {state?.ok && <p role="status" className={state.done ? "pf-ok" : ""}>{state.done ? `보냈습니다. 성공 ${state.sent}대, 실패 ${state.failed}대, 사라진 기기 정리 ${state.removed}대` : `보내는 중… ${state.sent + state.failed + state.removed}/${state.total}`}</p>}
      {confirm ? (
        <div className="eu-confirm" role="alertdialog" aria-label="알림 보내기 확인">
          <span>“{f.title}” 알림을 {subscribers}대에 보냅니다. 보낸 알림은 취소할 수 없습니다.</span>
          <button type="button" className="eu-danger" onClick={send}>보내기</button>
          <button type="button" onClick={() => setConfirm(false)}>취소</button>
        </div>
      ) : (
        <div className="pf-actions"><button type="button" disabled={busy || !f.title.trim() || !f.body.trim()} onClick={() => setConfirm(true)}>알림 보내기</button></div>
      )}
    </form>
  );
}
