"use client";
import { useEffect, useState } from "react";

const STEPS = [{ v: "1", label: "기본", ch: "가" }, { v: "2", label: "크게", ch: "가" }];

/** 글자 크기 2단계(기본·크게, 기본이 첫 번째)(고령 사용자 배려, docs/04 S11). 선택은 이 기기에만 저장 */
export function TextSize() {
  const [cur, setCur] = useState("1");
  useEffect(() => { setCur(document.documentElement.dataset.textSize ?? "1"); }, []);
  const pick = (v: string) => { document.documentElement.dataset.textSize = v; try { localStorage.setItem("text-size", v); } catch {} setCur(v); };
  return (
    <div className="text-size" role="group" aria-label="글자 크기">
      {STEPS.map((s, i) => (
        <button key={s.v} type="button" aria-pressed={cur === s.v} aria-label={`글자 ${s.label}`} title={s.label} onClick={() => pick(s.v)} style={{ fontSize: `calc(${(0.8 + i * 0.18).toFixed(2)}rem * var(--ts, 1))` }}>{s.ch}</button>
      ))}
    </div>
  );
}
