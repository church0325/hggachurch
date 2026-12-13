"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type Photo = { src: string; alt: string };

/** 가로로 넘기는 사진 모음: 자동 넘김(멈춤 단추·마우스/손가락이 올라가면 멈춤), ‹ › 단추, "3 / 12" 위치 표시, 누르면 크게 보기 */
const AUTO_MS = 4000;
export function PhotoSlider({ photos, label }: { photos: Photo[]; label: string }) {
  const track = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(0);
  const [big, setBig] = useState<number | null>(null);
  const [playing, setPlaying] = useState(true); // 사용자가 누르는 멈춤/재생
  const [hold, setHold] = useState(false); // 마우스·손가락·키보드가 올라가 있는 동안 잠시 멈춤
  const [reduced, setReduced] = useState(false); // 움직임 줄이기 설정이면 자동 넘김 없음
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(m.matches);
    const on = () => setReduced(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  const onScroll = useCallback(() => {
    const t = track.current;
    const first = t?.firstElementChild as HTMLElement | null;
    if (!t || !first) return;
    const step = first.offsetWidth + 12;
    // 끝에 닿으면 마지막 사진 번호로 보인다(한 화면에 여러 장이 보여 끝까지 가도 번호가 모자라지 않게)
    setCur(t.scrollLeft + t.clientWidth >= t.scrollWidth - 4 ? photos.length - 1 : Math.min(photos.length - 1, Math.max(0, Math.round(t.scrollLeft / step))));
  }, [photos.length]);
  const go = (d: -1 | 1) => {
    const t = track.current;
    const first = t?.firstElementChild as HTMLElement | null;
    if (!t || !first) return;
    // 처음에서 ‹ 를 누르면 마지막으로, 마지막에서 › 를 누르면 처음으로(자동 넘김처럼 돌고 돈다)
    const atStart = t.scrollLeft <= 2;
    const atEnd = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4;
    if (d === -1 && atStart) t.scrollTo({ left: t.scrollWidth, behavior: "smooth" });
    else if (d === 1 && atEnd) t.scrollTo({ left: 0, behavior: "smooth" });
    else t.scrollBy({ left: d * (first.offsetWidth + 12), behavior: "smooth" });
  };
  useEffect(() => {
    if (!playing || hold || reduced || big !== null || photos.length < 2) return;
    const id = window.setInterval(() => {
      const t = track.current;
      const first = t?.firstElementChild as HTMLElement | null;
      if (!t || !first || document.hidden) return;
      const atEnd = t.scrollLeft + t.clientWidth >= t.scrollWidth - 4;
      t.scrollTo({ left: atEnd ? 0 : t.scrollLeft + first.offsetWidth + 12, behavior: "smooth" });
    }, AUTO_MS);
    return () => window.clearInterval(id);
  }, [playing, hold, reduced, big, photos.length]);
  useEffect(() => {
    if (big === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBig(null);
      else if (e.key === "ArrowLeft") setBig((i) => (i === null ? i : (i + photos.length - 1) % photos.length));
      else if (e.key === "ArrowRight") setBig((i) => (i === null ? i : (i + 1) % photos.length));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [big, photos.length]);

  return (
    <div className="ps" role="region" aria-label={label}
      onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)}
      onTouchStart={() => setHold(true)} onTouchEnd={() => setHold(false)} onTouchCancel={() => setHold(false)}
      onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <div className="ps-track" ref={track} onScroll={onScroll}>
        {photos.map((p, i) => (
          <button key={i} type="button" className="ps-item" onClick={() => setBig(i)} aria-label={`${p.alt} 크게 보기`}>
            <img src={p.src} alt={p.alt} loading="lazy" />
          </button>
        ))}
      </div>
      <div className="ps-bar">
        <span aria-live="polite">{cur + 1} / {photos.length}</span>
        <span className="ps-btns">
          {!reduced && photos.length > 1 && (
            <button type="button" className="ps-play" onClick={() => setPlaying((v) => !v)} aria-label={playing ? "자동 넘김 멈춤" : "자동 넘김 재생"} aria-pressed={!playing}><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{playing ? <><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></> : <path d="M8 5v14l11-7z" />}</svg></button>
          )}
          <button type="button" onClick={() => go(-1)} aria-label="이전 사진">‹</button>
          <button type="button" onClick={() => go(1)} aria-label="다음 사진">›</button>
        </span>
      </div>
      {big !== null && (
        <div className="ps-big" role="dialog" aria-modal="true" aria-label={photos[big].alt} onClick={() => setBig(null)}>
          <img src={photos[big].src} alt={photos[big].alt} onClick={(e) => e.stopPropagation()} />
          <button type="button" className="ps-x" onClick={() => setBig(null)} aria-label="닫기">✕</button>
          <button type="button" className="ps-nav l" onClick={(e) => { e.stopPropagation(); setBig((big + photos.length - 1) % photos.length); }} aria-label="이전 사진">‹</button>
          <button type="button" className="ps-nav r" onClick={(e) => { e.stopPropagation(); setBig((big + 1) % photos.length); }} aria-label="다음 사진">›</button>
        </div>
      )}
    </div>
  );
}
