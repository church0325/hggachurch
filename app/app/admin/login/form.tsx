"use client";
import { useActionState, useRef } from "react";
import { login } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, undefined);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={action} className="form">
      <label>관리자 번호(숫자 6자리)
        <input
          name="pin" type="password" inputMode="numeric" pattern="\d{6}" maxLength={6} autoComplete="current-password" required autoFocus
          onChange={(e) => {
            // 숫자 6자리가 채워지면 버튼을 누르지 않아도 바로 로그인한다(확인 중에는 다시 보내지 않음)
            const v = e.currentTarget.value.replace(/\D/g, "");
            if (v !== e.currentTarget.value) e.currentTarget.value = v;
            if (v.length === 6 && !pending) form.current?.requestSubmit();
          }}
        />
      </label>
      {state?.error && <p role="alert" className="error">{state.error}</p>}
      <button disabled={pending}>{pending ? "확인 중…" : "로그인"}</button>
    </form>
  );
}
