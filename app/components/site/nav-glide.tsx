"use client";
import { useEffect } from "react";
import { dashSteps, glideRect } from "../../src/lib/glide";

/** 마우스(키보드 초점)가 놓인 메뉴 아래로 밑줄(.glide)을 옮긴다. 모양과 움직임은 CSS가 맡는다 */
export function NavGlide() {
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(".pc-nav");
    if (!nav) return;
    const hide = (root: HTMLElement) => root.querySelectorAll(".glide").forEach((g) => g.removeAttribute("data-on"));
    let last: number | null = null; // 방금 열려 있던 서브 메뉴 상자의 왼쪽 위치
    const slide = (e: Event) => {
      const drop = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(".dropdown");
      if (!drop || (e.type === "focusin" && drop.contains(e.target as HTMLElement))) return;
      drop.removeAttribute("data-slide");
      const left = drop.getBoundingClientRect().left;
      if (last !== null && Math.round(last - left) !== 0) {
        drop.style.setProperty("--from", `${Math.round(last - left)}px`);
        drop.setAttribute("data-slide", "");
      }
      last = left;
    };
    const move = (e: Event) => {
      const a = (e.target as Element).closest("a");
      if (!a) return;
      const box = a.closest<HTMLElement>(".dropdown") ?? nav;
      const bar = box.querySelector<HTMLElement>(":scope > .glide");
      if (!bar) return;
      const r = box.getBoundingClientRect();
      const p = glideRect(a.getBoundingClientRect(), { left: r.left, top: r.top, clientLeft: box.clientLeft, clientTop: box.clientTop }, parseFloat(getComputedStyle(a).paddingLeft) || 0);
      bar.style.setProperty("--x", `${p.x}px`);
      bar.style.setProperty("--y", `${p.y}px`);
      bar.style.width = `${p.w}px`;
      if (box !== nav) {
        // 서브 점선은 미끄러지지 않고, 항목을 옮길 때마다 가운데에서 다시 퍼진다
        const at = `${p.y}`;
        if (bar.hasAttribute("data-on") && bar.dataset.at === at) return;
        bar.dataset.at = at;
        bar.style.setProperty("--n", `${dashSteps(p.w)}`);
        bar.removeAttribute("data-on");
      }
      if (bar.hasAttribute("data-on")) return;
      void bar.offsetWidth; // 새 자리를 먼저 반영해, 처음 나타날 때는 미끄러지지 않게 한다
      bar.setAttribute("data-on", "");
    };
    const leave = () => { last = null; hide(nav); };
    const blur = (e: FocusEvent) => { if (!nav.contains(e.relatedTarget as HTMLElement | null)) leave(); };
    // 서브 메뉴가 닫히면 그 밑줄도 지워, 다시 열 때 처음부터 나타나게 한다
    const closeSub = (e: Event) => { const sub = (e.currentTarget as Element).querySelector<HTMLElement>(".dropdown"); if (sub) hide(sub); };
    const items = Array.from(nav.querySelectorAll(".nav-item"));
    nav.addEventListener("pointerover", move);
    nav.addEventListener("focusin", move);
    nav.addEventListener("pointerleave", leave);
    nav.addEventListener("focusout", blur);
    items.forEach((i) => { i.addEventListener("pointerleave", closeSub); i.addEventListener("pointerenter", slide); i.addEventListener("focusin", slide); });
    return () => {
      nav.removeEventListener("pointerover", move);
      nav.removeEventListener("focusin", move);
      nav.removeEventListener("pointerleave", leave);
      nav.removeEventListener("focusout", blur);
      items.forEach((i) => { i.removeEventListener("pointerleave", closeSub); i.removeEventListener("pointerenter", slide); i.removeEventListener("focusin", slide); });
    };
  }, []);
  return null;
}
