/** YouTube 주소에서 영상 번호(11자)만 뽑는다. 못 알아보면 null. 넣을 수 있는 주소: watch?v=, youtu.be/, shorts/, embed/, live/ */
export function youtubeId(input: string | undefined | null): string | null {
  const s = (input ?? "").trim();
  if (!s) return null;
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = u.hostname.replace(/^(www|m)\./, "");
  const ID = /^[A-Za-z0-9_-]{11}$/;
  let id: string | null = null;
  if (host === "youtu.be") id = u.pathname.split("/")[1] ?? null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const [a, b] = u.pathname.split("/").filter(Boolean);
    id = a === "watch" ? u.searchParams.get("v") : ["shorts", "embed", "live", "v"].includes(a) ? (b ?? null) : null;
  }
  return id && ID.test(id) ? id : null;
}

/** 재생 주소(쿠키를 덜 쓰는 youtube-nocookie, 관련 영상은 같은 채널만) */
export const youtubeEmbed = (id: string, autoplay = false) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1${autoplay ? "&autoplay=1&playsinline=1" : ""}`;
