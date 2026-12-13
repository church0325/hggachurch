import { PageShell } from "../../../components/site/page-template";
import { CopyButton } from "../../../components/site/copy-button";
import { LineIcon } from "../../../components/site/line-icon";
import { Sprig, Divider } from "../../../components/site/of-parts";
import { getSetting } from "../../../src/db/content";
import { RichText } from "../../../components/site/rich-text";
import { accountLine, resolveOffering, type Offering } from "../../../src/lib/offering";

export const dynamic = "force-dynamic";
export const metadata = { title: "온라인 헌금" };

const Lines = ({ text }: { text: string }) => <>{text.split("\n").map((l, i) => <p key={i}>{l}</p>)}</>;

export default async function OfferingPage() {
  const raw = await getSetting<Offering>("offering");
  const o = resolveOffering(raw);
  const [main, ...others] = o.accounts;
  return (
    <PageShell title="온라인 헌금" pathname="/worship/offering">
      {!main ? <p className="muted" data-edit="setting:offering">준비 중입니다.</p> : (
        <div className="of" data-edit="setting:offering">
          <section className="of-hero" aria-labelledby="of-h">
            <div className="of-hero-top">
              <div className="of-hero-text">
                <span className="of-church"><LineIcon name="church" /><Sprig className="l" /></span>
                {o.heading && <h2 id="of-h" data-edit-field="heading">{o.heading}</h2>}
                <Divider />
                {o.intro && <div className="of-intro" data-edit-field="intro"><RichText text={o.intro} /></div>}
              </div>
              <div className="of-visual" aria-hidden="true">
                <div className="of-phone"><LineIcon name="hand-heart" /><span>온라인 헌금</span></div>
                <div className="of-heart"><LineIcon name="heart" /></div>
              </div>
            </div>
            <div className="of-acct" data-edit-field="accounts">
              <span className="of-acct-tab">헌금 계좌번호{main.purpose ? ` · ${main.purpose}` : ""}</span>
              <dl>
                <div><dt><LineIcon name="landmark" />입금은행</dt><dd>{main.bank}</dd></div>
                <div><dt><LineIcon name="credit-card" />계좌번호<CopyButton text={main.number} label="계좌번호 복사" compact /></dt><dd className="of-no">{main.number}</dd></div>
                <div><dt><LineIcon name="user-round" />예금주</dt><dd>{main.holder}</dd></div>
              </dl>
            </div>
            {o.pillars.some(Boolean) && (
              <div className="of-pillars">
                <ul>
                  {(["hand-heart", "gift", "bell", "church"] as const).map((ic, i) => o.pillars[i] ? <li key={ic} data-edit-field={`pillar${i + 1}`}><span><LineIcon name={ic} /></span>{o.pillars[i]}</li> : null)}
                </ul>
                {o.verse && <p className="of-verse" data-edit-field="verse">{o.verse}</p>}
              </div>
            )}
          </section>

          {others.length > 0 && (
            <ul className="accounts of-others">
              {others.map((a, i) => (
                <li key={i} className="account">
                  {a.purpose && <span className="muted">{a.purpose}</span>}
                  <strong>{accountLine(a)}</strong>
                  <CopyButton text={a.number} label="계좌번호 복사" />
                </li>
              ))}
            </ul>
          )}

          {(o.depositText || o.contactTitle || o.contactText || o.contactPhone) && (
            <section className="of-info">
              <div className="of-cards">
                {o.depositText && (
                  <article className="of-card">
                    <span className="of-badge"><LineIcon name="hand-heart" /></span>
                    <h3 data-edit-field="depositTitle">{o.depositTitle}</h3>
                    <Divider />
                    <div data-edit-field="depositText"><Lines text={o.depositText} /></div>
                  </article>
                )}
                {(o.contactTitle || o.contactText || o.contactPhone) && (
                  <article className="of-card">
                    <span className="of-badge"><LineIcon name="phone" /></span>
                    {o.contactTitle && <h3 data-edit-field="contactTitle">{o.contactTitle}</h3>}
                    <Divider />
                    {o.contactText && <div data-edit-field="contactText"><Lines text={o.contactText} /></div>}
                    {o.contactPhone && (
                      <p className="of-phone-line" data-edit-field="contactPhone contactRole">
                        {o.contactRole && <span>{o.contactRole} </span>}
                        <a href={`tel:${o.contactPhone.replace(/[^0-9+]/g, "")}`}>{o.contactPhone}</a>
                      </p>
                    )}
                  </article>
                )}
              </div>
              <div className="of-band" aria-hidden="true"><Sprig className="l" /><LineIcon name="church" /><Sprig className="r" /></div>
            </section>
          )}

        </div>
      )}
    </PageShell>
  );
}
