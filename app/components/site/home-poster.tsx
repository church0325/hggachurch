import type { CSSProperties } from "react";
import { LineIcon } from "./line-icon";
import { Divider, Sprig } from "./of-parts";
import { bodyScale, hasPoster, posterIcon, titleScale, type HomePoster } from "../../src/lib/poster";

/**
 * 홈 바로가기 아래의 독립 구역: 왼쪽 40% 교회소개(글·사진 → CSS 카드), 오른쪽 60% 교회 표어 포스터(사진).
 * PC는 높이 고정, 휴대폰은 위(교회소개)·아래(표어)로 쌓고 높이는 글·사진에 맞춘다. 비어 있으면 그리지 않는다.
 */
export function HomePosterSection({ poster, editing = false }: { poster: HomePoster | null | undefined; editing?: boolean }) {
  if (!hasPoster(poster) || !poster) {
    // 아직 비어 있어도 관리자의 편집 화면에서는 입력할 자리를 보여 준다(방문자에게는 아무것도 그리지 않는다)
    return editing ? (
      <section className="poster poster-empty" aria-label="교회 소개(비어 있음)" data-edit="setting:home-poster">
        <div className="poster-grid single"><p className="poster-hint">교회소개 · 표어 포스터 구역입니다. 아직 비어 있어 방문자에게는 보이지 않습니다. 이 칸을 눌러 내용을 입력해 주세요.</p></div>
      </section>
    ) : null;
  }
  const items = (poster.introItems ?? []).filter((i) => i.text?.trim()).slice(0, 3);
  const title = poster.introTitle?.trim() ?? "", sub = poster.introSub?.trim() ?? "";
  const hasIntro = !!(title || sub || items.length);
  const hasImg = !!poster.introImage;
  const icon = posterIcon([title, sub, ...items.map((i) => i.text)].join(" "), poster.introIcon);
  const hasMotto = !!poster.mottoImage;
  return (
    <section className="poster" aria-label="교회 소개" data-edit="setting:home-poster">
      <div className={`poster-grid${hasIntro && hasMotto ? "" : " single"}`}>
        {hasIntro && (
          <article className={`poster-intro${poster.introFont ? ` f-${poster.introFont}` : ""}`} data-reveal>
            <div className="poster-intro-body">
              {poster.introImage && <img className="poster-intro-img" data-edit-field="introImage introImageAlt" src={poster.introImage} alt={poster.introImageAlt?.trim() || ""} loading="lazy" />}
              {/* 예배 시간 카드와 같은 구조: 원형 배지 → 제목 → ♥ 구분선 → 소제목 → 줄로 나뉜 내용 */}
              <span className="of-badge" data-edit-field="introIcon"><LineIcon name={icon} /></span>
              {title && <h3 className={`poster-title t${titleScale(title, hasImg)}`} data-edit-field="introTitle">{title}</h3>}
              <Divider />
              {sub && <strong className="poster-sub" data-edit-field="introSub">{sub}</strong>}
              {items.length > 0 && (
                <ul className={`poster-items b${bodyScale(items, hasImg)}`} data-edit-field="introItems introFont">
                  {items.map((it, i) => <li key={i}>{it.text}</li>)}
                </ul>
              )}
            </div>
            {/* 카드 맨 아래 대표 색 띠(예배 시간 구역과 같은 잎 가지 + 교회 아이콘 장식) */}
            <div className="of-band poster-band" aria-hidden="true"><Sprig className="l" /><LineIcon name={icon} /><Sprig className="r" /></div>
          </article>
        )}
        {hasMotto && (
          <figure className="poster-motto" data-reveal style={{ "--i": 1 } as CSSProperties}>
            <img data-edit-field="mottoImage mottoImageAlt" src={poster.mottoImage} alt={poster.mottoImageAlt?.trim() || "교회 표어 포스터"} loading="lazy" />
          </figure>
        )}
      </div>
    </section>
  );
}
