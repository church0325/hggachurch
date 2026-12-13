"use client";
import { useState } from "react";
import { sermonThumb } from "../../src/lib/sermon";

/** 유튜브 썸네일(16:9). 큰 그림이 없는 영상은 한 단계 작은 그림으로, 그것도 안 되면 대표 색 바탕으로 바꾼다 */
export function SermonThumb({ id, eager }: { id: string; eager?: boolean }) {
  const [step, setStep] = useState<"max" | "hq" | "none">("max");
  if (step === "none") return <span className="sm-ph" aria-hidden />;
  return (
    <img
      src={sermonThumb(id, step)}
      alt=""
      loading={eager ? "eager" : "lazy"}
      width={640}
      height={360}
      referrerPolicy="no-referrer"
      onError={() => setStep((s) => (s === "max" ? "hq" : "none"))}
      onLoad={(e) => { if (e.currentTarget.naturalWidth <= 120) setStep((s) => (s === "max" ? "hq" : "none")); }} // 큰 그림이 없으면 유튜브가 120px 짜리 빈 그림을 준다
    />
  );
}
