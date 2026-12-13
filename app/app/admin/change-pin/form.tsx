"use client";
import { useActionState } from "react";
import { change } from "./actions";

export function ChangePinForm({ forced }: { forced: boolean }) {
  const [state, action, pending] = useActionState(change, undefined);
  const f = { type: "password", inputMode: "numeric" as const, pattern: "\\d{6}", maxLength: 6, required: true };
  return (
    <form action={action} className="form">
      {forced && <p>처음 로그인했습니다. 보안을 위해 번호를 바꿔 주세요.</p>}
      <label>현재 번호<input name="current" autoComplete="current-password" {...f} /></label>
      <label>새 번호(숫자 6자리)<input name="next" autoComplete="new-password" {...f} /></label>
      <label>새 번호 확인<input name="confirm" autoComplete="new-password" {...f} /></label>
      {state?.error && <p role="alert" className="error">{state.error}</p>}
      <button disabled={pending}>{pending ? "저장 중…" : "번호 바꾸기"}</button>
    </form>
  );
}
