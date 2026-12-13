"use client";
import { useEffect } from "react";

/**
 * 스크롤 효과 두 가지. 서버가 만든 화면에 속성만 붙인다(글·사진은 원래 보이는 상태).
 * - data-reveal: 화면에 들어오면 부드럽게 나타나고, 완전히 벗어나면 되돌아가 위·아래 어느 방향에서도 다시 나타난다
 * - data-parallax: 배경 그림이 스크롤보다 천천히 움직인다
 * "움직임 줄이기"를 켠 기기에서는 아무것도 하지 않는다.
 */
export function ScrollFx() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        const el = e.target as HTMLElement;
        if (e.intersectionRatio >= 0.12) el.dataset.state = "in";
        else if (!e.isIntersecting) el.dataset.state = e.boundingClientRect.top < 0 ? "above" : "below";
      }
    }, { threshold: [0, 0.12] });
    const watched = new Set<Element>();
    const watch = () => document.querySelectorAll("[data-reveal]").forEach((el) => {
      if (!watched.has(el)) { watched.add(el); io.observe(el); }
    });
    watch();
    // 편집 보기에서 화면이 새로 그려지면 새 요소도 관찰
    const mo = new MutationObserver(watch);
    mo.observe(document.body, { childList: true, subtree: true });

    let frame = 0;
    const move = () => {
      frame = 0;
      document.querySelectorAll<HTMLElement>("[data-parallax]").forEach((bg) => {
        const box = bg.parentElement!.getBoundingClientRect();
        if (box.bottom < 0 || box.top > innerHeight) return;
        // -1(위로 다 지나감) ~ 1(아래에서 막 들어옴)
        const p = Math.max(-1, Math.min(1, (box.top + box.height / 2 - innerHeight / 2) / ((innerHeight + box.height) / 2)));
        bg.style.transform = `translate3d(0, ${(-p * box.height * 0.16).toFixed(1)}px, 0)`;
      });
    };
    const onScroll = () => { frame ||= requestAnimationFrame(move); };
    move();
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);

    return () => {
      io.disconnect();
      mo.disconnect();
      cancelAnimationFrame(frame);
      removeEventListener("scroll", onScroll);
      removeEventListener("resize", onScroll);
      watched.forEach((el) => delete (el as HTMLElement).dataset.state);
    };
  }, []);
  return null;
}
