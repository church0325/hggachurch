"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** 말씀나눔 검색 상자: 입력을 멈추면(0.3초) 주소의 ?q= 가 바뀌며 목록이 자동으로 걸러진다. 예배 구분(?s=)·연도는 그대로, 쪽은 1쪽으로 */
export function SermonSearch({ initial, total }: { initial: string; total?: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [value, setValue] = useState(initial);
  const [pending, start] = useTransition();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => {
      const next = new URLSearchParams(sp.toString());
      next.delete("page");
      if (value.trim()) next.set("q", value.trim()); else next.delete("q");
      const qs = next.toString();
      start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  // iPhone용 크롬이 form·input에 __gcruniqueid 속성을 덧붙여 하이드레이션 경고가 나므로 이 두 요소만 경고를 끈다(화면 동작과 무관)
  return (
    <form suppressHydrationWarning className="sm-search" role="search" onSubmit={(e) => e.preventDefault()}>
      <label className="sr-only" htmlFor="sm-q">말씀나눔 검색</label>
      <input suppressHydrationWarning id="sm-q" type="search" value={value} onChange={(e) => setValue(e.target.value)} placeholder="제목·본문·설교자·날짜로 검색" autoComplete="off" maxLength={40} />
      {value && <button type="button" className="sm-clear" onClick={() => setValue("")} aria-label="검색어 지우기">✕</button>}
      <p className="sm-count" role="status" aria-live="polite">{pending ? "찾는 중…" : initial.trim() && total !== undefined ? `‘${initial.trim()}’ 검색 결과 ${total}건` : ""}</p>
    </form>
  );
}
