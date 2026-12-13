import { PageShell } from "../../../components/site/page-template";
import { getList } from "../../../src/db/content";
import { arrangeStaff } from "../../../src/lib/staff";

export const dynamic = "force-dynamic";
export const metadata = { title: "섬기는 사람들" };

type Person = { name: string; role?: string; group?: string; email?: string; photo?: string };

/** 사각형 사진(없으면 이름 첫 글자) 밑에 가운데로 직분·이름, 구분선, E-mail */
function Card({ p }: { p: Person }) {
  return (
    <li className="staff-card">
      {p.photo ? <img className="staff-photo" src={p.photo} alt={p.name} loading="lazy" /> : <div className="staff-photo ph" aria-hidden>{p.name.trim().slice(0, 1)}</div>}
      <div className="staff-who">{p.role && <span className="muted">{p.role}</span>}<strong>{p.name}</strong></div>
      {p.email && (
        <>
          <hr className="staff-line" />
          <a className="staff-email" href={`mailto:${p.email}`}>{p.email}</a>
        </>
      )}
    </li>
  );
}

export default async function Staff() {
  const people = await getList<Person>("staff");
  // 원로목사·당회장·담임목사는 최상단(번호 순), 나머지는 구분별로 처음 나온 순서
  const { top, groups } = arrangeStaff(people);
  return (
    <PageShell title="섬기는 사람들" pathname="/about/staff">
      <div data-edit="list:staff" className="staff-area">
        {people.length === 0 ? <p className="muted">준비 중입니다.</p> : (
          <>
            {top.length > 0 && <ul className="staff-top" aria-label="목회 책임자">{top.map((p, i) => <Card key={i} p={p} />)}</ul>}
            {groups.map(([g, list]) => (
              <section key={g} className="staff-group">
                <h2>{g}</h2>
                <ul className="staff-grid">{list.map((p, i) => <Card key={i} p={p} />)}</ul>
              </section>
            ))}
          </>
        )}
      </div>
    </PageShell>
  );
}
