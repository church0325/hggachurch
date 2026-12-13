import { HeroBackdrop } from "./hero-backdrop";
import { heroMedia } from "../../src/lib/hero-media";

type HeroContent = { textColor?: string; eyebrow?: string; title?: string; subtitle?: string; image?: string; images?: { image?: string; alt?: string }[]; youtube?: string; video?: string };

/** 홈 상단 큰 화면. 배경은 MP4 > 유튜브 > 사진(두 장 이상이면 자동 슬라이드) 순(영상은 소리 없이 자동 재생·반복). 없으면 대표 색 그라디언트. 글자 가독성을 위해 어둡게 덮는다 */
export function Hero({ name, tagline, content }: { name: string; tagline?: string; content?: HeroContent }) {
  const media = heroMedia(content);
  const first = media.kind === "image" ? media.src : media.kind === "slides" ? media.srcs[0] : media.kind === "video" ? media.poster : undefined;
  const moving = media.kind === "video" || media.kind === "youtube" || media.kind === "slides";
  return (
    <section data-edit="setting:hero" className={`hero${first ? " has-image" : ""}${moving ? " has-video" : ""}`} style={{ color: content?.textColor, ...(first ? { backgroundImage: `linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)), url(${first})` } : {}) }}>
      {media.kind === "video" && <HeroBackdrop kind="video" src={media.src} poster={media.poster} />}
      {media.kind === "youtube" && <HeroBackdrop kind="youtube" id={media.id} />}
      {media.kind === "slides" && <HeroBackdrop kind="slides" srcs={media.srcs} />}
      <div className="hero-inner">
        {content?.eyebrow && <p className="hero-eyebrow" data-edit-field="eyebrow">{content.eyebrow}</p>}
        <h1 data-edit-field="title">{content?.title ?? tagline ?? name}</h1>
        {content?.subtitle && <p className="hero-sub" data-edit-field="subtitle">{content.subtitle}</p>}
      </div>
    </section>
  );
}
