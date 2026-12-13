import { LineIcon } from "./line-icon";
import { splitDate } from "../../src/lib/board-view";
import { mediaUrl } from "../../src/db/posts";

export type PostRow = { id: string; title: string; date: string; summary: string | null; thumbKey: string | null; coverKey: string | null; photoCount?: number };

/** 교회소식·선교 소식·공지: 첫 쪽의 첫 글은 큰 대표 카드, 나머지는 날짜 카드 줄 */
export function NewsFeed({ board, rows, withFeature }: { board: string; rows: PostRow[]; withFeature: boolean }) {
  const feature: PostRow | undefined = withFeature ? rows[0] : undefined;
  const items = withFeature ? rows.slice(1) : rows;
  return (
    <div className="nw">
      {feature && (() => {
        const d = splitDate(feature.date);
        const cover = feature.coverKey ?? feature.thumbKey;
        return (
          <a data-reveal className="nw-feature" href={`/${board}/${feature.id}`}>
            <div className="nw-fmedia">{cover ? <img src={mediaUrl(cover)} alt="" loading="eager" /> : <span className="nw-fph" aria-hidden><LineIcon name="church" /></span>}</div>
            <div className="nw-fbody">
              <span className="bl-badge">최신 글</span>
              <span className="nw-fdate">{d?.full ?? feature.date}</span>
              <strong className="nw-ftitle">{feature.title}</strong>
              {feature.summary && <p className="nw-fsum">{feature.summary}</p>}
              <span className="bl-btn">자세히 보기 →</span>
            </div>
          </a>
        );
      })()}
      {items.length > 0 && (
        <ul className="nw-list">
          {items.map((r, i) => {
            const d = splitDate(r.date);
            const thumb = r.thumbKey ?? r.coverKey;
            return (
              <li key={r.id} data-reveal style={{ ["--i" as string]: Math.min(i, 4) }}>
                <a className="nw-item" href={`/${board}/${r.id}`}>
                  <span className="nw-date">{d ? <><b>{d.dd}</b><small>{d.year}.{d.mm}</small></> : <small>{r.date}</small>}</span>
                  {thumb && <img className="nw-thumb" src={mediaUrl(thumb)} alt="" loading="lazy" width={120} height={90} />}
                  <span className="nw-main"><strong>{r.title}</strong>{r.summary && <span className="nw-sum">{r.summary}</span>}</span>
                  <span className="nw-go" aria-hidden>→</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
