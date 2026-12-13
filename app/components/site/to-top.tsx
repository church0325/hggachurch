"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** 오른쪽 아래 둥근 "위로 가기" 버튼. 조금 내려간 뒤에만 보이고, 관리자 화면에는 없다 */
export function ToTop() {
  const pathname = usePathname();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const on = () => setShow(window.scrollY > 300);
    on();
    addEventListener("scroll", on, { passive: true });
    return () => removeEventListener("scroll", on);
  }, [pathname]);
  if (!show || pathname.startsWith("/admin")) return null;
  const up = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
  };
  return (
    <button type="button" className="to-top" onClick={up} aria-label="맨 위로 가기" title="맨 위로">
      <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden><path fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" d="M5 15l7-7 7 7" /></svg>
    </button>
  );
}
