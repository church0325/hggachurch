import { PageShell } from "../../components/site/page-template";
import { getList, getSetting } from "../../src/db/content";
import { RichText } from "../../components/site/rich-text";
import { LineIcon } from "../../components/site/line-icon";
import { Sprig, Divider } from "../../components/site/of-parts";

export const dynamic = "force-dynamic";
export const metadata = { title: "예배 시간" };

type Slot = { name: string; time: string; place?: string };
type Notice = { lead?: string; noticeTitle?: string; noticeBody?: string };

export default async function Worship() {
  const [slots, ministries, notice] = await Promise.all([getList<Slot>("worship"), getList<Slot>("ministries"), getSetting<Notice>("worship")]);
  // 표 대신 목록: 좁은 화면에서 열이 글자 단위로 꺾이지 않게, 한 행 = 이름(굵게) + "시간 · 장소"
  const list = (rows: Slot[]) => (
    <ul className="ws-list">
      {rows.map((s, i) => {
        const when = [s.time, s.place].filter(Boolean).join(" · ");
        return <li key={i}><strong>{s.name}</strong>{when && <span>{when}</span>}</li>;
      })}
    </ul>
  );
  return (
    <PageShell title="예배 시간" pathname="/worship">
      <div data-edit="setting:worship">
        {notice?.lead && <div data-edit-field="lead"><RichText text={notice.lead} /></div>}
        {notice?.noticeBody && <aside className="notice" data-edit-field="noticeBody noticeTitle"><strong>{notice.noticeTitle ?? "안내"}</strong> — {notice.noticeBody}</aside>}
      </div>
      {/* 선교 구역과 같은 카드: 배지 → 제목 → ♥ 구분선 → 목록. 부서별 모임이 없으면 카드는 하나 */}
      <div className="of ip-of">
        <section className="of-info">
          <div className="of-cards">
            <article className="of-card" data-edit="list:worship">
              <span className="of-badge"><LineIcon name="church" /></span>
              <h3>예배 시간</h3>
              <Divider />
              {slots.length === 0 ? <p className="muted">준비 중입니다.</p> : list(slots)}
            </article>
            {ministries.length > 0 && (
              <article className="of-card" data-edit="list:ministries">
                <span className="of-badge"><LineIcon name="users" /></span>
                <h3>부서별 모임</h3>
                <Divider />
                {list(ministries)}
              </article>
            )}
          </div>
          <div className="of-band" aria-hidden="true"><Sprig className="l" /><LineIcon name="church" /><Sprig className="r" /></div>
        </section>
      </div>
    </PageShell>
  );
}
