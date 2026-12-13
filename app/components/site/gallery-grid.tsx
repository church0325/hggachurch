import { LineIcon } from "./line-icon";
import { mediaUrl } from "../../src/db/posts";
import { splitDate } from "../../src/lib/board-view";
import type { PostRow } from "./news-list";

/** 갤러리 목록: 앨범 카드. 호버하면 사진이 확대되고 안쪽 테두리가 나타난다. 사진 수 배지 */
export function GalleryGrid({ board, rows }: { board: string; rows: PostRow[] }) {
  return (
    <div className="gl-grid">
      {rows.map((r, i) => {
        const key = r.thumbKey ?? r.coverKey;
        const d = splitDate(r.date);
        return (
          <a key={r.id} data-reveal style={{ ["--i" as string]: Math.min(i, 5) }} href={`/${board}/${r.id}`} className="gl-card">
            <span className="gl-media">
              {key ? <img src={mediaUrl(key)} alt="" loading={i < 6 ? "eager" : "lazy"} width={400} height={300} /> : <span className="gl-ph" aria-hidden><LineIcon name="images" /></span>}
              {!!r.photoCount && <span className="gl-count"><LineIcon name="images" />{r.photoCount}</span>}
            </span>
            <span className="gl-info"><strong>{r.title}</strong><small>{d?.full ?? r.date}</small></span>
          </a>
        );
      })}
    </div>
  );
}
