"use client";
import { useEffect, useRef, useState } from "react";
import { youtubeEmbed } from "../../src/lib/youtube";

/** "동작 줄이기"를 켠 사람에게는 저절로 움직이는 영상을 쓰지 않는다 */
const calm = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 대표 영상(MP4): 소리 없이 자동 재생·반복(방문자가 소리를 켤 수 있다).
 * 화면에 보일 때만 재생하고 벗어나면 멈춘다. 브라우저가 자동 재생을 막으면 표지 사진과 재생 단추가 그대로 남는다.
 */
export function HeroVideo({ src, poster, label, auto }: { src: string; poster?: string; label: string; auto: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || !auto || calm()) return;
    v.muted = true; // 소리가 없어야 자동 재생이 허용된다
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) v.play().catch(() => {}); else v.pause(); }, { threshold: 0.4 });
    io.observe(v);
    return () => io.disconnect();
  }, [auto, src]);
  return <video ref={ref} src={src} poster={poster} controls playsInline muted={auto} loop={auto} preload="metadata" aria-label={label} />;
}

/** 대표 영상(유튜브): 자동 재생은 소리 없이(mute=1), 반복은 loop=1 + playlist */
export function HeroYoutube({ id, label, auto }: { id: string; label: string; auto: boolean }) {
  const [on, setOn] = useState(auto);
  useEffect(() => { if (auto && calm()) setOn(false); }, [auto]);
  const src = youtubeEmbed(id) + (on ? `&autoplay=1&mute=1&loop=1&playlist=${id}&playsinline=1` : "");
  return <iframe src={src} title={label} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />;
}
