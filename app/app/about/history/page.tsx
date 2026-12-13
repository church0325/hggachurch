import { PageShell } from "../../../components/site/page-template";
import { DecadeTabs } from "../../../components/site/decade-tabs";
import { getList } from "../../../src/db/content";
import { decadeOf } from "../../../src/text";
import { decadesOf, pickDecade } from "../../../src/lib/decade";

export const dynamic = "force-dynamic";
export const metadata = { title: "교회연혁" };

type Year = { year: string; entries: { date?: string; lines: string[] }[] };

export default async function History({ searchParams }: { searchParams: Promise<{ decade?: string }> }) {
  const [list, { decade }] = await Promise.all([getList<Year>("history"), searchParams]);
  const years = list.sort((a, b) => parseInt(b.year, 10) - parseInt(a.year, 10)); // 최신 연도부터
  const decades = decadesOf(years.map((y) => y.year));
  const active = pickDecade(decades, decade); // 주소의 ?decade= 가 맞으면 그것, 아니면 가장 최근 연대
  return (
    <PageShell title="교회연혁" pathname="/about/history">
      {years.length === 0 ? <p className="muted">준비 중입니다.</p> : (
        <div data-edit="list:history">
          <DecadeTabs
            decades={decades}
            active={active}
            panels={decades.map((d) => (
              <section key={d} className="decade">
                <h2>{d}</h2>
                <ol className="timeline">
                  {years.filter((y) => decadeOf(y.year) === d).map((y) => (
                    <li key={y.year}>
                      <h3>{y.year}년</h3>
                      <ul>{(y.entries ?? []).map((e, i) => <li key={i}>{e.date && <span className="muted">{e.date} </span>}{(e.lines ?? []).join(" ")}</li>)}</ul>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          />
        </div>
      )}
    </PageShell>
  );
}
