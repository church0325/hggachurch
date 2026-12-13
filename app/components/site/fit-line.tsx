"use client";
import { useEffect, useRef } from "react";
import { fitFontSize } from "../../src/lib/fit-line";

/**
 * 글을 항상 한 줄로 보여 주는 제목. 칸보다 길면 글자 크기를 줄여 맞추고(최소 minRem),
 * 그래도 넘치면 …로 줄인다(CSS `.fit-line`). 스크립트가 켜지기 전에도 한 줄이며 넘치면 …로 보인다.
 * 창 폭, 글자 크기 단추, 글꼴 불러오기, 편집으로 글이 바뀔 때 다시 맞춘다.
 */
export function FitLine({ children, className = "", minRem = 1 }: { children: React.ReactNode; className?: string; minRem?: number }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = -1;
    let busy = false;
    const fit = () => {
      if (busy) return;
      busy = true;
      el.style.fontSize = ""; // 원래 크기로 되돌려 다시 잰다
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const next = fitFontSize(parseFloat(getComputedStyle(el).fontSize), el.clientWidth, el.scrollWidth, minRem * rem);
      if (next !== null) el.style.fontSize = `${next}px`;
      width = el.clientWidth;
      busy = false;
    };
    fit();
    const ro = new ResizeObserver(() => { if (el.clientWidth !== width) fit(); }); // 폭이 바뀔 때만(글자 크기를 바꾸면 높이도 바뀌어 반복되지 않게)
    ro.observe(el);
    const mo = new MutationObserver(fit); // 글이 바뀔 때(편집 보기)
    mo.observe(el, { childList: true, characterData: true, subtree: true });
    const mo2 = new MutationObserver(fit); // 글자 크기 단추(<html data-text-size>)
    mo2.observe(document.documentElement, { attributes: true, attributeFilter: ["data-text-size"] });
    document.fonts?.ready.then(fit);
    return () => { ro.disconnect(); mo.disconnect(); mo2.disconnect(); };
  }, [minRem]);
  return <h3 ref={ref} className={`fit-line ${className}`.trim()}>{children}</h3>;
}
