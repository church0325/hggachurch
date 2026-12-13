import { youtubeId } from "./youtube";

type HeroMediaInput = { image?: string; images?: { image?: string }[]; youtube?: string; video?: string } | undefined | null;
export type HeroMedia =
  | { kind: "video"; src: string; poster?: string }
  | { kind: "youtube"; id: string }
  | { kind: "slides"; srcs: string[] }
  | { kind: "image"; src: string }
  | { kind: "none" };

/** 배경 사진들: 여러 장 `images`를 우선하고, 없으면 예전 한 장 `image` */
export function heroImages(c: HeroMediaInput): string[] {
  const list = (c?.images ?? []).map((i) => i?.image).filter((x): x is string => !!x);
  return list.length ? list : c?.image ? [c.image] : [];
}

/** 첫 사진(다른 구역이 히어로 사진을 빌려 쓸 때) */
export const firstHeroImage = (c: HeroMediaInput) => heroImages(c)[0];

/** 히어로 배경으로 보일 것: MP4 > 유튜브 > 사진(두 장 이상이면 자동 슬라이드) > 없음. 알아볼 수 없는 유튜브 주소는 건너뛴다. 영상일 때 첫 사진은 영상 시작 전·움직임 줄이기 때 쓰는 표지 */
export function heroMedia(c: HeroMediaInput): HeroMedia {
  const imgs = heroImages(c);
  if (c?.video) return { kind: "video", src: c.video, ...(imgs[0] ? { poster: imgs[0] } : {}) };
  const id = youtubeId(c?.youtube);
  if (id) return { kind: "youtube", id };
  if (imgs.length >= 2) return { kind: "slides", srcs: imgs };
  if (imgs.length === 1) return { kind: "image", src: imgs[0] };
  return { kind: "none" };
}

/** 유튜브 배경 재생 주소: 소리 없이 자동 재생·반복, 조작부·제목 숨김(방문자는 멈춤 단추로 멈춘다) */
export const youtubeBackground = (id: string) =>
  `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&mute=1&loop=1&playlist=${id}&controls=0&playsinline=1&rel=0&modestbranding=1&disablekb=1`;
