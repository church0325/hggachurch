import { PageShell } from "../../../components/site/page-template";
import { LineIcon } from "../../../components/site/line-icon";
import { Sprig, Divider } from "../../../components/site/of-parts";
import { getSetting } from "../../../src/db/content";
import { getSite } from "../../../src/db/site";
import { INTRO_ICONS, resolveIntro, type Intro } from "../../../src/lib/intro";

export const dynamic = "force-dynamic";
export const metadata = { title: "교회소개" };

export default async function Intro() {
  const [raw, site] = await Promise.all([getSetting<Intro>("intro"), getSite()]);
  const { items, verse, verseRef } = resolveIntro(raw);
  return (
    <PageShell title="교회소개" pathname="/about/intro">
      <div className="of intro-poster" data-edit="setting:intro">
        <section className="intro-hero" aria-labelledby="intro-h">
          <span className="of-church"><Sprig className="l" /><LineIcon name="church" /><Sprig className="r" /></span>
          <h2 id="intro-h">{site.name}</h2>
          <Divider />
          <p>교회 안내</p>
        </section>

        {items.length > 0 && (
          <ol className="intro-cards" data-edit-field="items">
            {items.map((it, i) => (
              <li key={i} className="of-card intro-card">
                <span className="intro-no" aria-hidden="true">{i + 1}</span>
                <span className="of-badge"><LineIcon name={INTRO_ICONS[i % INTRO_ICONS.length]} /></span>
                <h3><span className="sr-only">{i + 1}. </span>{it.title}</h3>
                <Divider />
                <div className="intro-body">{it.lines.map((l, j) => <p key={j}>{l}</p>)}</div>
              </li>
            ))}
          </ol>
        )}

        {verse && (
          <figure className="intro-verse" data-edit-field="verse verseRef">
            <blockquote>“{verse}”</blockquote>
            {verseRef && <figcaption>{verseRef}</figcaption>}
          </figure>
        )}
      </div>
    </PageShell>
  );
}
