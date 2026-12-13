"use client";
import { useEffect, useRef } from "react";

/** 표(`.fm-table`) 안에서 마우스가 올라간 줄(`.fm-row`)을 따라 바탕색 막대가 부드럽게 미끄러져 옮겨 간다. 마우스가 표를 벗어나면 서서히 사라진다.
 *  터치 화면·움직임 줄이기 설정에서는 쓰지 않는다(CSS 의 줄 호버 색으로 대신). */
export function RowGlide({ children }: { children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = box.current, b = bar.current;
    if (!el || !b) return;
    const mq = window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)");
    if (!mq.matches) return;
    el.classList.add("fm-glide-on");
    let shown = false;
    const move = (row: HTMLElement) => {
      const top = row.offsetTop, h = row.offsetHeight;
      if (!shown) { // 처음 나타날 때는 제자리에서 번지듯 보이게(이동 전환 없이 위치부터 잡는다)
        b.style.transition = "none"; b.style.transform = `translateY(${top}px)`; b.style.height = `${h}px`;
        void b.offsetHeight; b.style.transition = "";
        shown = true;
      } else { b.style.transform = `translateY(${top}px)`; b.style.height = `${h}px`; }
      b.style.opacity = "1";
    };
    const leave = () => { b.style.opacity = "0"; shown = false; };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const row = (e.target as HTMLElement).closest<HTMLElement>(".fm-row");
      if (row && el.contains(row)) move(row); else leave(); // 머리 줄·여백 위에서는 막대를 걷는다
    };
    el.addEventListener("pointerover", over);
    el.addEventListener("pointerleave", leave);
    return () => { el.removeEventListener("pointerover", over); el.removeEventListener("pointerleave", leave); el.classList.remove("fm-glide-on"); };
  }, []);
  return <div ref={box} className="fm-glide"><span ref={bar} className="fm-glide-bar" aria-hidden="true" />{children}</div>;
}
