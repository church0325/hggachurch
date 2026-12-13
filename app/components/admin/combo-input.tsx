"use client";
import { useEffect, useId, useRef, useState } from "react";

/**
 * 목록에서 고르거나 직접 입력하는 콤보 상자. 브라우저 기본 <datalist>는 이미 값이 있으면 그 값과 맞는 항목만 보여 주므로 쓰지 않고,
 * 화살표를 누르거나 칸을 누를 때마다 **항상 전체 목록**을 보여 준다(고른 항목은 표시). 키보드: ↓↑ 이동, Enter 선택, Esc 닫기.
 */
export function ComboInput({ value, onChange, options, maxLength, placeholder, describedBy, invalid, label }: {
  value: string; onChange: (v: string) => void; options: string[]; maxLength?: number; placeholder?: string; describedBy?: string; invalid?: boolean; label: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const show = () => { setActive(Math.max(0, options.indexOf(value))); setOpen(true); };
  const pick = (v: string) => { onChange(v); setOpen(false); input.current?.focus(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); if (!open) show(); else setActive((i) => (i + 1) % options.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); if (!open) show(); else setActive((i) => (i - 1 + options.length) % options.length); }
    else if (e.key === "Enter" && open && active >= 0) { e.preventDefault(); pick(options[active]); }
    else if (e.key === "Escape" && open) { e.preventDefault(); setOpen(false); }
  };

  return (
    <div className="combo" ref={box}>
      <input
        ref={input} type="text" role="combobox" aria-expanded={open} aria-controls={list} aria-autocomplete="none" aria-label={label}
        value={value} onChange={(e) => onChange(e.target.value)} onFocus={() => { if (!open) show(); }} onClick={() => { if (!open) show(); }} onKeyDown={onKey}
        maxLength={maxLength} placeholder={placeholder} autoComplete="off" aria-describedby={describedBy} aria-invalid={invalid}
      />
      <button type="button" className="combo-btn" tabIndex={-1} aria-label={`${label} 목록 ${open ? "닫기" : "열기"}`} onClick={() => { if (open) setOpen(false); else { show(); input.current?.focus(); } }}>▾</button>
      {open && (
        <ul id={list} role="listbox" className="combo-list">
          {options.map((o, i) => (
            <li key={o} role="option" aria-selected={o === value} className={`${i === active ? "on " : ""}${o === value ? "sel" : ""}`.trim() || undefined}
              onPointerDown={(e) => e.preventDefault()} onClick={() => pick(o)} onMouseEnter={() => setActive(i)}>{o}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
