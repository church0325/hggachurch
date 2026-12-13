import { PageShell } from "../../../components/site/page-template";
import { SimpleTable } from "../../../components/site/table";
import { RichText } from "../../../components/site/rich-text";
import { getSite } from "../../../src/db/site";
import { getSetting } from "../../../src/db/content";
import { mapEmbedUrl } from "../../../src/text";
import { shuttleRows } from "../../../src/lib/shuttle";
import { transitIcon } from "../../../src/lib/quick-icon";
import { LineIcon } from "../../../components/site/line-icon";

export const dynamic = "force-dynamic";
export const metadata = { title: "오시는 길" };

type Location = { mapEmbed?: string; directionsTitle?: string; directions?: { title: string; body: string }[] };
type Car = { name: string; table?: { head: string[]; rows: string[][] } };

export default async function LocationPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const [site, loc, shuttle, { tab }] = await Promise.all([getSite(), getSetting<Location>("location"), getSetting<{ cars?: Car[] }>("shuttle"), searchParams]);
  const cars = shuttle?.cars ?? [];
  const hasShuttle = cars.length > 0;
  const current = tab === "shuttle" && hasShuttle ? "shuttle" : "map"; // 차량이 없으면 약도만
  const { address, phone, fax } = site.contact;
  const embed = mapEmbedUrl(address, loc?.mapEmbed);
  const tel = [phone && `TEL ${phone}`, fax && `FAX ${fax}`].filter(Boolean).join(" · ");
  return (
    <PageShell title="오시는 길" pathname="/about/location">
      <h2 className="sub-heading">오시는 길</h2>
      {hasShuttle && (
        <nav className="loc-tabs" aria-label="오시는 길 구분">
          <a href="/about/location" aria-current={current === "map" ? "page" : undefined}>약도</a>
          <a href="/about/location?tab=shuttle" aria-current={current === "shuttle" ? "page" : undefined}>차량운행</a>
        </nav>
      )}
      {current === "map" ? (
        !embed ? <p className="muted">준비 중입니다. (관리자 화면의 교회 기본 정보에 주소를 입력해 주세요)</p> : (
          <div data-edit="setting:location">
            <iframe data-edit-field="mapEmbed" className="map" src={embed} title={`${site.name} 위치 지도`} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
            <div className="loc-card">
              <strong>{[site.denomination, site.name].filter(Boolean).join(" ")}</strong>
              {address && <span>{address}</span>}
              {tel && <span>{tel}</span>}
              {address && <a className="loc-link" href={`https://map.kakao.com/link/search/${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer">지도 앱에서 보기</a>}
            </div>
            {(loc?.directions?.length ?? 0) > 0 && (
              <div data-edit-field="directions">
                <h3 className="loc-section-title" data-edit-field="directionsTitle">{loc?.directionsTitle?.trim() || "교통편 안내"}</h3>
                <div className="loc-card dir-card">
                  {loc!.directions!.map((d, i) => (
                    <section key={i} className="dir-item">
                      <h4 className="dir-title"><LineIcon name={transitIcon(d.title)} />{d.title}</h4>
                      <RichText text={d.body} />
                    </section>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      ) : (
        <div data-edit="setting:shuttle">
          <div data-edit-field="cars">
            {cars.map((c, i) => {
              const t = c.table && c.table.head.length > 0 ? shuttleRows(c.table) : null;
              return (
                <section key={i} className="car">
                  <h3 className="car-title">{c.name}</h3>
                  {t ? <div className="car-table"><SimpleTable head={t.head} rows={t.rows} /></div> : <p className="muted">준비 중입니다.</p>}
                </section>
              );
            })}
          </div>
        </div>
      )}
    </PageShell>
  );
}
