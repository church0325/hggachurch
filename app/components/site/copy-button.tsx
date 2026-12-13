"use client";
import { useState } from "react";
import { LineIcon } from "./line-icon";

/** 계좌번호 등 짧은 글을 복사. 복사 권한이 없으면 안내만 바꾼다 */
export function CopyButton({ text, label = "복사", compact = false }: { text: string; label?: string; compact?: boolean }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");
  const copy = async () => {
    // 권한 창이 떠서 응답이 없는 경우를 대비해 시간 제한을 둔다(1.5초). 실패하면 옛 방식(선택 후 복사)으로 한 번 더 시도
    // http 주소(같은 와이파이 시험 등)에서는 브라우저가 navigator.clipboard 자체를 주지 않으므로 먼저 있는지 확인한다
    const viaApi = async () => {
      if (!navigator.clipboard?.writeText) return false;
      try { return await Promise.race([navigator.clipboard.writeText(text).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 1500))]); } catch { return false; }
    };
    const viaSelect = () => {
      const ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch {}
      ta.remove(); return ok;
    };
    const ok = (await viaApi()) || viaSelect();
    setState(ok ? "ok" : "fail");
    setTimeout(() => setState("idle"), 2500);
  };
  if (compact) {
    // 계좌번호 칸 옆의 작은 알약 단추: 아이콘 + "복사"(누르면 "복사됨"). 복사가 막힌 환경이면 단추 아래에 짧은 안내
    return (
      <>
        <button type="button" className="copy-pill" onClick={copy} aria-label={`${label}`}>
          <LineIcon name={state === "ok" ? "check" : "copy"} />
          <span aria-live="polite">{state === "ok" ? "복사됨" : "복사"}</span>
        </button>
        {state === "fail" && <small className="copy-hint" role="status">복사가 안 됩니다. 번호를 직접 눌러 복사해 주세요.</small>}
      </>
    );
  }
  return <button type="button" className="btn copy" onClick={copy} aria-live="polite">{state === "ok" ? "복사했습니다" : state === "fail" ? "직접 선택해 복사하세요" : label}</button>;
}
