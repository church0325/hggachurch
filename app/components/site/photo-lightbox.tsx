"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AUTO_SLIDE_MS, SLIDE_TOAST_MS, SLIDE_TOAST_TEXT, canAutoSlide, stepIndex } from "../../src/lib/board-view";
import { Chevron, CloseIcon } from "./chevron";
import { Toast } from "./toast";

export type LightboxPhoto = { thumb: string; full: string; alt: string; width?: number; height?: number };

/**
 * 글의 사진 격자 + 페이지 안 사진 보기(라이트박스).
 * 스크립트가 꺼져 있으면 사진은 원본으로 가는 링크(새 탭)로 동작한다.
 * 열리면: 자동 슬라이드로 시작(가운데 토스트 1초, 멈춤/재생 단추)하고, 좌우 화살표·키보드(←→, Esc)·터치 스와이프로 직접 넘길 수도 있다(직접 넘기면 4초 타이머가 다시 시작). 장수(3 / 24)와 원본 열기가 있다.
 */
/** layout "viewer" = 큰 사진 한 장씩 넘겨 보기 + 아래 썸네일 줄(갤러리), "grid" = 작은 사진 격자, "full" = 한 줄에 한 장 본문 폭에 꽉 차게(교회소식 등 글 속 사진) */
export function PhotoLightbox({ photos, title, layout = "grid" }: { photos: LightboxPhoto[]; title: string; layout?: "viewer" | "grid" | "full" }) {
  const [open, setOpen] = useState<number | null>(null);
  const [cur, setCur] = useState(0); // 뷰어에서 지금 보이는 사진(크게 본 뒤 닫으면 마지막 사진 자리로)
  const trigger = useRef<HTMLElement | null>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const touchX = useRef<number | null>(null);
  const [playing, setPlaying] = useState(true); // 자동 슬라이드(열 때마다 켜진 채 시작)
  const [toast, setToast] = useState(false);
  const [reduced, setReduced] = useState(false); // 움직임 줄이기 설정이면 꺼진 채 시작
  useEffect(() => { setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  const n = photos.length;
  const go = useCallback((d: -1 | 1) => setOpen((i) => (i === null ? i : stepIndex(i, d, n))), [n]);
  const close = useCallback(() => { setOpen(null); trigger.current?.focus(); }, []);

  useEffect(() => {
    if (open === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeBtn.current?.focus();
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open === null, close, go]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (open !== null) setCur(open); }, [open]);
  // 열릴 때: 자동 슬라이드로 시작하고 가운데에 토스트를 1초 보인다
  const isOpen = open !== null;
  useEffect(() => {
    if (!isOpen) { setToast(false); return; }
    const auto = canAutoSlide(n, reduced);
    setPlaying(auto);
    if (!auto) return;
    setToast(true);
    const t = setTimeout(() => setToast(false), SLIDE_TOAST_MS);
    return () => clearTimeout(t);
  }, [isOpen, n, reduced]);
  // 자동 넘김: 4초마다 다음 사진(탭이 가려져 있으면 쉼). 직접 넘겨 open이 바뀌면 타이머가 다시 시작된다
  useEffect(() => {
    if (open === null || !playing || n < 2) return;
    const id = window.setInterval(() => { if (!document.hidden) go(1); }, AUTO_SLIDE_MS);
    return () => window.clearInterval(id);
  }, [open, playing, n, go]);
  const slide = (d: -1 | 1) => setCur((i) => stepIndex(i, d, n));
  // 뷰어에서 앞뒤 사진을 미리 받아 넘길 때 바로 보이게
  useEffect(() => {
    if (layout !== "viewer" || n < 2) return;
    for (const d of [-1, 1] as const) { const im = new Image(); im.src = photos[stepIndex(cur, d, n)].full; }
  }, [layout, cur, photos, n]);
  // 앞뒤 사진을 미리 받아 넘길 때 바로 보이게
  useEffect(() => {
    if (open === null) return;
    for (const d of [-1, 1] as const) { const im = new Image(); im.src = photos[stepIndex(open, d, n)].full; }
  }, [open, photos, n]);

  const shown = open === null ? null : photos[open];
  const viewer = layout === "viewer" && n > 0 ? (
    <div className="gv">
      <div className="gv-stage" tabIndex={0} role="group" aria-label={`${title} 사진 ${cur + 1} / ${n}`}
        onKeyDown={(e) => { if (e.key === "ArrowLeft") { e.preventDefault(); slide(-1); } else if (e.key === "ArrowRight") { e.preventDefault(); slide(1); } }}
        onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
        onTouchEnd={(e) => { const x = touchX.current; touchX.current = null; if (x === null) return; const dx = e.changedTouches[0].clientX - x; if (Math.abs(dx) > 50) slide(dx < 0 ? 1 : -1); }}>
        <button type="button" className="gv-main" aria-label={`${photos[cur].alt || title} 크게 보기`} onClick={(e) => { trigger.current = e.currentTarget; setOpen(cur); }}>
          <img key={photos[cur].full} src={photos[cur].full} alt={photos[cur].alt} />
        </button>
        {n > 1 && <button type="button" className="gv-nav gv-prev" aria-label="이전 사진" onClick={() => slide(-1)}><Chevron dir="prev" /></button>}
        {n > 1 && <button type="button" className="gv-nav gv-next" aria-label="다음 사진" onClick={() => slide(1)}><Chevron dir="next" /></button>}
        <span className="gv-count" aria-live="polite">{cur + 1} / {n}</span>
      </div>
      {photos[cur].alt && <p className="gv-cap">{photos[cur].alt}</p>}
      {n > 1 && (
        <div className="gv-thumbs">
          {photos.map((p, i) => (
            <button key={i} type="button" aria-current={i === cur ? "true" : undefined} aria-label={`${i + 1}번째 사진 보기`} onClick={() => setCur(i)}>
              <img src={p.thumb} alt="" loading={i < 12 ? "eager" : "lazy"} />
            </button>
          ))}
        </div>
      )}
    </div>
  ) : null;
  return (
    <>
      {viewer}
      {layout !== "viewer" && <div className={`photos lb-grid${layout === "full" ? " lb-full" : ""}`}>
        {photos.map((p, i) => (
          <a key={i} href={p.full} target="_blank" rel="noopener noreferrer" aria-label={`${p.alt || title} 크게 보기`}
            onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); trigger.current = e.currentTarget; setOpen(i); }}>
            <img src={p.thumb} alt={p.alt} width={p.width} height={p.height} loading={i === 0 ? "eager" : "lazy"} />
          </a>
        ))}
      </div>}
      {shown && open !== null && (
        <div className="lb" role="dialog" aria-modal="true" aria-label={`${title} 사진 보기`} onClick={(e) => { if (e.target === e.currentTarget) close(); }}
          onTouchStart={(e) => { touchX.current = e.touches[0].clientX; }}
          onTouchEnd={(e) => { const x = touchX.current; touchX.current = null; if (x === null) return; const dx = e.changedTouches[0].clientX - x; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); }}>
          <button ref={closeBtn} type="button" className="lb-close" aria-label="닫기" onClick={close}><CloseIcon /></button>
          {n > 1 && <button type="button" className="lb-nav lb-prev" aria-label="이전 사진" onClick={() => go(-1)}><Chevron dir="prev" /></button>}
          <figure className="lb-fig">
            <img key={shown.full} src={shown.full} alt={shown.alt || `${title} ${open + 1}번째 사진`} />
            {shown.alt && <figcaption>{shown.alt}</figcaption>}
          </figure>
          {n > 1 && <button type="button" className="lb-nav lb-next" aria-label="다음 사진" onClick={() => go(1)}><Chevron dir="next" /></button>}
          <div className="lb-bar">
            {n > 1 && (
              <button type="button" className="lb-play" onClick={() => setPlaying((v) => !v)} aria-pressed={!playing} aria-label={playing ? "자동 슬라이드 멈춤" : "자동 슬라이드 재생"}>
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{playing ? <><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></> : <path d="M8 5v14l11-7z" />}</svg>
              </button>
            )}
            <span aria-live="polite">{open + 1} / {n}</span><a href={shown.full} target="_blank" rel="noopener noreferrer">원본 열기</a></div>
        </div>
      )}
      {toast && <Toast text={SLIDE_TOAST_TEXT} />}
    </>
  );
}
