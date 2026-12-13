import { boardQuery } from "../../src/lib/board-view";

/** 연도 탭(전체 · 2026 · 2025 …). 링크만 쓰므로 스크립트 없이 동작하고 주소(?year=)를 공유할 수 있다. 연도가 둘 미만이면 보이지 않는다. 고른 글 수(size)는 유지한다 */
export function YearTabs({ basePath, years, active, size }: { basePath: string; years: string[]; active?: string; size?: number }) {
  if (years.length < 2) return null;
  return (
    <nav className="yr-tabs" aria-label="연도 선택">
      <a href={boardQuery(basePath, { size })} aria-current={active ? undefined : "page"}>전체</a>
      {years.map((y) => <a key={y} href={boardQuery(basePath, { year: y, size })} aria-current={active === y ? "page" : undefined}>{y}</a>)}
    </nav>
  );
}
