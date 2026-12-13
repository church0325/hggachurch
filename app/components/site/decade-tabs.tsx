"use client";
import { useEffect, useState } from "react";

/**
 * 연혁의 연대 탭(2020s, 1990s…): 누른 연대만 보인다. 이동 없이 즉시 바뀌고 주소에 `?decade=`를 남긴다(새로고침·공유해도 같은 탭).
 * 모든 연대는 서버가 이미 그려 두고 `hidden`으로만 가린다. 처음 화면부터 선택된 연대만 보여 깜빡임이 없다.
 * 스크립트가 꺼져 있어도 탭은 `?decade=` 링크로 동작한다.
 */
export function DecadeTabs({ decades, active, panels }: { decades: string[]; active: string; panels: React.ReactNode[] }) {
  const [sel, setSel] = useState(active);
  const cur = decades.includes(sel) ? sel : (decades[0] ?? ""); // 편집으로 선택한 연대가 사라져도 안전하게
  useEffect(() => { setSel(active); }, [active]);
  useEffect(() => {
    // 옛 주소(#d-1990s)로 들어온 경우
    const m = /^#d-(\d{4}s|기타)$/.exec(window.location.hash);
    if (m && decades.includes(m[1])) setSel(m[1]);
  }, [decades]);
  const pick = (d: string) => (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // 새 탭으로 열기 등은 그대로
    e.preventDefault();
    setSel(d);
    window.history.replaceState(null, "", `?decade=${d}`);
  };
  return (
    <>
      <nav className="decades" id="decades" role="tablist" aria-label="연대 선택">
        {decades.map((d) => (
          <a key={d} role="tab" id={`tab-${d}`} aria-selected={cur === d} aria-controls={`d-${d}`} href={`?decade=${d}`} onClick={pick(d)}>{d}</a>
        ))}
      </nav>
      {decades.map((d, i) => (
        <div key={d} id={`d-${d}`} className="decade-panel" role="tabpanel" aria-labelledby={`tab-${d}`} hidden={cur !== d}>{panels[i]}</div>
      ))}
    </>
  );
}
