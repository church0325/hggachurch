import { mediaUrl } from "../../src/db/posts";

type GalleryPost = { id: string; title: string; date: string; thumbKey: string | null; coverKey: string | null };

/** 갤러리 최근 글 카드. 대표 사진(작은 그림 우선)이 없는 글만 색 칸 */
export function RecentGallery({ posts }: { posts: GalleryPost[] }) {
  if (posts.length === 0) return null;
  return (
    <section className="recent">
      <div className="recent-head"><h2>갤러리</h2><a href="/gallery">더보기</a></div>
      <div className="cards">
        {posts.map((p, i) => (
          <a data-reveal style={{ ["--i" as string]: i }} key={p.id} href={`/gallery/${p.id}`} className="card">{p.thumbKey || p.coverKey ? <img className="thumb" src={mediaUrl((p.thumbKey ?? p.coverKey)!)} alt="" loading="lazy" width={400} height={300} /> : <div className="thumb" aria-hidden />}<strong>{p.title}</strong><span className="muted">{p.date}</span></a>
        ))}
      </div>
    </section>
  );
}
