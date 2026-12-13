"use client";
import { useEffect, useRef, useState } from "react";
import { youtubeBackground } from "../../src/lib/hero-media";

/**
 * 히어로 배경(MP4·유튜브 영상, 또는 사진 여러 장 자동 슬라이드): 글 뒤에 깔린다. 영상은 소리 없이 자동 재생·반복, 사진은 5초마다 부드럽게 바뀐다(열리자마자 시작).
 * - "움직임 줄이기"를 켠 기기에서는 영상 없이 배경 사진만 보인다
 * - MP4는 화면에서 벗어나면 멈추고 돌아오면 다시 재생한다
 * - 우하단 멈춤/재생 단추(유튜브는 멈추면 영상을 내리고 배경 사진으로 돌아간다)
 */
/** 멈춤 단추: 평소에는 숨어 있고, 터치하면 이 시간(ms) 동안 보인다. 마우스를 올리거나 키보드로 선택해도 보인다 */
const REVEAL_MS = 3000;
/** 사진 슬라이드: 한 장이 보이는 시간(ms) */
const SLIDE_MS = 5000;

export function HeroBackdrop({ kind, src, id, poster, srcs }: { kind: "video" | "youtube" | "slides"; src?: string; id?: string; poster?: string; srcs?: string[] }) {
  const [calm, setCalm] = useState(true); // 확인하기 전에는 영상을 틀지 않는다
  const [playing, setPlaying] = useState(true);
  const [cur, setCur] = useState(0);
  const [shown, setShown] = useState(false); // 터치로 잠깐 보이는 중
  const btn = useRef<HTMLButtonElement>(null);
  const ref = useRef<HTMLVideoElement>(null);
  const count = srcs?.length ?? 0;
  useEffect(() => { setCalm(window.matchMedia("(prefers-reduced-motion: reduce)").matches); }, []);
  useEffect(() => {
    const v = ref.current;
    if (!v || calm) return;
    v.muted = true;
    if (!playing) { v.pause(); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.2 });
    io.observe(v);
    return () => io.disconnect();
  }, [calm, playing, src]);
  // 터치: 히어로를 누르면 멈춤 단추가 3초간 나타난다(마우스는 CSS 호버, 키보드는 포커스로 나타남)
  useEffect(() => {
    const hero = btn.current?.closest(".hero");
    if (!hero) return;
    let t: number | undefined;
    const on = (e: Event) => {
      if ((e as PointerEvent).pointerType === "mouse") return;
      setShown(true);
      window.clearTimeout(t);
      t = window.setTimeout(() => setShown(false), REVEAL_MS);
    };
    hero.addEventListener("pointerdown", on);
    return () => { hero.removeEventListener("pointerdown", on); window.clearTimeout(t); };
  }, [calm]);
  // 사진 슬라이드: 열리자마자 SLIDE_MS마다 다음 사진(탭이 가려져 있으면 쉼)
  useEffect(() => {
    if (kind !== "slides" || calm || !playing || count < 2) return;
    const t = window.setInterval(() => { if (!document.hidden) setCur((i) => (i + 1) % count); }, SLIDE_MS);
    return () => window.clearInterval(t);
  }, [kind, calm, playing, count]);
  if (calm) return null;
  return (
    <>
      <div className="hero-media" aria-hidden="true" data-edit-field="images youtube video">
        {kind === "slides" && srcs?.map((u, i) => <img key={u} className={`hero-slide${i === cur ? " on" : ""}`} src={u} alt="" loading={i < 2 ? "eager" : "lazy"} />)}
        {kind === "video" && src && <video ref={ref} src={src} poster={poster} autoPlay muted loop playsInline preload="auto" tabIndex={-1} />}
        {kind === "youtube" && id && playing && <iframe src={youtubeBackground(id)} title="배경 영상" allow="autoplay; encrypted-media" referrerPolicy="strict-origin-when-cross-origin" tabIndex={-1} />}
      </div>
      <button ref={btn} type="button" className={`hero-play${shown ? " on" : ""}`} onClick={() => setPlaying((v) => !v)} aria-pressed={!playing} aria-label={kind === "slides" ? (playing ? "배경 슬라이드 멈춤" : "배경 슬라이드 재생") : playing ? "배경 영상 멈춤" : "배경 영상 재생"}>
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{playing ? <><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></> : <path d="M8 5v14l11-7z" />}</svg>
      </button>
    </>
  );
}
