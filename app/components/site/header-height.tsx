"use client";
import { useEffect } from "react";

/** 머리글 높이를 `--header-h`로 알려 준다(서브 메뉴 탭이 머리글 바로 밑에 붙도록). 높이는 글자 크기·로고·창 폭에 따라 달라진다 */
export function HeaderHeight() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!header) return;
    const set = () => document.documentElement.style.setProperty("--header-h", `${header.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(header);
    return () => ro.disconnect();
  }, []);
  return null;
}
