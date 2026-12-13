import { splitDate } from "../../src/lib/board-view";
import { decodeSermon } from "../../src/lib/sermon";
import { youtubeId } from "../../src/lib/youtube";
import { SermonThumb } from "./sermon-thumb";
import type { PostRow } from "./news-list";

type SermonRow = PostRow & { sermonBody?: string | null };

/** 말씀나눔 목록: 유튜브 썸네일 카드(한 줄 4개). 호버하면 썸네일이 살짝 어두워지고 가운데에 재생 단추가 나타난다 */
export function SermonGrid({ rows }: { rows: SermonRow[] }) {
  return (
    <div className="sm-grid">
      {rows.map((r, i) => {
        const s = decodeSermon(r.sermonBody);
        const vid = youtubeId(s?.youtube);
        const d = splitDate(r.date);
        return (
          <a key={r.id} data-reveal style={{ ["--i" as string]: Math.min(i, 5) }} href={`/sermon/${r.id}?play=1`} className="sm-card" aria-label={`${r.title} 영상 보기`}>
            <span className="sm-media">
              {vid ? <SermonThumb id={vid} eager={i < 4} /> : <span className="sm-ph" aria-hidden />}
              <span className="sm-play" aria-hidden><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" /></svg></span>
            </span>
            <span className="sm-info">
              <small className="sm-date">{d?.full ?? r.date}</small>
              {(s?.scripture || s?.season) && <span className="sm-tags">{s?.scripture && <span className="sm-tag">{s.scripture}</span>}{s?.season && <span className="sm-tag sm-season">{s.season}</span>}</span>}
              <strong className="sm-title">{r.title}</strong>
              {s?.preacher && <small className="sm-preacher">설교 {s.preacher}</small>}
            </span>
          </a>
        );
      })}
    </div>
  );
}
