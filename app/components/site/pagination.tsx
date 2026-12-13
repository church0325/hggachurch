import { pagerHref } from "../../src/lib/board-view";
import { Chevron } from "./chevron";

/** 쪽 번호 이동. 주소의 ?page=N만 쓰므로 스크립트 없이 동작 */
export function Pagination({ basePath, page, pageCount }: { basePath: string; page: number; pageCount: number }) {
  if (pageCount <= 1) return null;
  const href = (n: number) => pagerHref(basePath, n);
  // 쪽이 많으면 현재 쪽 둘레만 보여 준다
  const nums = Array.from({ length: pageCount }, (_, i) => i + 1).filter((n) => n === 1 || n === pageCount || Math.abs(n - page) <= 2);
  return (
    <nav aria-label="쪽 이동" className="pager">
      {page > 1 ? <a className="pg-arrow" href={href(page - 1)} aria-label="이전 쪽"><Chevron dir="prev" /></a> : <span aria-hidden className="pg-arrow off"><Chevron dir="prev" /></span>}
      {nums.map((n, i) => (
        <span key={n} className="pn">
          {i > 0 && n - nums[i - 1] > 1 && <span aria-hidden>…</span>}
          <a href={href(n)} aria-current={n === page ? "page" : undefined}>{n}</a>
        </span>
      ))}
      {page < pageCount ? <a className="pg-arrow" href={href(page + 1)} aria-label="다음 쪽"><Chevron dir="next" /></a> : <span aria-hidden className="pg-arrow off"><Chevron dir="next" /></span>}
    </nav>
  );
}
