"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/** 노회 서식 검색 상자: 입력을 멈추면(0.3초) 주소의 ?q= 가 바뀌며 8개 카테고리 전체에서 자동으로 걸러진다. Enter·검색 단추도 같다. 비우면 보던 탭으로 돌아간다 */
export function FormsSearch({ category, size, initial }: { category: string; size: number; initial: string }) {
  const router = useRouter();
  const [value, setValue] = useState(initial);
  const [, start] = useTransition();
  const first = useRef(true);
  const go = (v: string) => {
    const p = new URLSearchParams({ s: category });
    if (v.trim()) p.set("q", v.trim());
    if (size !== 10) p.set("size", String(size));
    start(() => router.replace(`/forms?${p.toString()}`, { scroll: false }));
  };
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => go(value), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  // iPhone용 크롬이 form·input에 __gcruniqueid 속성을 덧붙여 하이드레이션 경고가 나므로 이 두 요소만 경고를 끈다(화면 동작과 무관)
  return (
    <form suppressHydrationWarning className="fm-search" role="search" onSubmit={(e) => { e.preventDefault(); go(value); }}>
      <label className="sr-only" htmlFor="fm-q">서식 검색</label>
      <input suppressHydrationWarning id="fm-q" type="search" value={value} onChange={(e) => setValue(e.target.value)} placeholder="전체 서식에서 제목·번호 검색" maxLength={40} autoComplete="off" />
      <button type="submit">검색</button>
    </form>
  );
}
