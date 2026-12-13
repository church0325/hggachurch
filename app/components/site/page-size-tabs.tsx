import { PAGE_SIZES, boardQuery } from "../../src/lib/board-view";

/** "5개 · 10개 · 20개씩 보기". 링크만 쓰므로 스크립트 없이 동작하고, 고른 연도는 유지하며 1쪽으로 돌아간다 */
export function PageSizeTabs({ basePath, year, size }: { basePath: string; year?: string; size: number }) {
  return (
    <nav className="sz-tabs" aria-label="한 쪽에 보일 글 수">
      <span className="muted">보기</span>
      {PAGE_SIZES.map((n) => <a key={n} href={boardQuery(basePath, { year, size: n })} aria-current={size === n ? "true" : undefined}>{n}개</a>)}
    </nav>
  );
}
