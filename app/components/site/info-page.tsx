import type { Metadata } from "next";
import { Fragment } from "react";
import { notFound } from "next/navigation";
import { PageShell } from "./page-template";
import { RichText } from "./rich-text";
import { SimpleTable } from "./table";
import { LineIcon } from "./line-icon";
import { Sprig, Divider } from "./of-parts";
import { PhotoSlider } from "./photo-slider";
import { HeroVideo, HeroYoutube } from "./hero-media";
import { youtubeId } from "../../src/lib/youtube";
import { infoHref } from "../../src/church";
import { getSite } from "../../src/db/site";
import { getSetting } from "../../src/db/content";
import { isEditMode } from "../../src/content/mode";
import { EDITABLE_GROUP_IDS } from "../../src/lib/subpages";

/** 설정으로 만드는 안내 페이지(공동체 부서, 선교 구역 등). 내용은 site_settings의 "page:<이름>" */
type InfoPage = {
  title: string;
  image?: string; imageAlt?: string; youtube?: string; video?: string; autoplay?: boolean;
  tagline?: string; verse?: string; verseRef?: string;
  lead?: string;
  factsTitle?: string;
  facts?: { label: string; value: string }[];
  sections?: { heading?: string; items?: string[]; table?: { head: string[]; rows: string[][] } }[];
  gallery?: { image?: string; alt?: string }[];
};

/** 화면에 보이는 메뉴(부서를 관리자가 늘린 묶음 포함)에서 이 주소의 이름 */
const menuLabelIn = (menus: Awaited<ReturnType<typeof getSite>>["menus"], path: string) => menus.flatMap((m) => m.children ?? []).find((c) => c.href === path)?.label;

/** 구역 카드의 둥근 배지 아이콘: 제목에 따라 고르고, 모르면 순서대로 */
const SECTION_ICONS = ["globe", "church", "users", "hand-heart"] as const;
const sectionIcon = (heading: string | undefined, i: number) =>
  /선교사|해외|국가|나라/.test(heading ?? "") ? "globe" : /교회/.test(heading ?? "") ? "church" : /단체|기관|협회/.test(heading ?? "") ? "users" : SECTION_ICONS[i % SECTION_ICONS.length];

export async function infoMetadata(slug: string): Promise<Metadata> {
  const title = (await getSetting<InfoPage>(`page:${slug}`))?.title ?? menuLabelIn((await getSite()).menus, infoHref(slug));
  return title ? { title } : {};
}

export async function InfoPageView({ slug }: { slug: string }) {
  const path = infoHref(slug);
  const page = await getSetting<InfoPage>(`page:${slug}`);
  const site = await getSite();
  const menuLabel = (p: string) => menuLabelIn(site.menus, p);
  const inMenu = site.menus.some((m) => m.href === path || m.children?.some((c) => c.href === path));
  if (!page && !inMenu) notFound(); // 메뉴에도 없고 내용도 없으면 없는 페이지
  // 부서를 지우면 그 부서의 주소만 사라진다(내용은 남아 있어도 방문자에게는 없는 페이지). 같은 묶음의 다른 부서·색 띠는 그대로다.
  const groupId = slug.split("/")[0];
  const removed = EDITABLE_GROUP_IDS.includes(groupId) && !inMenu;
  const editing = removed ? await isEditMode() : false;
  if (removed && !editing) notFound();
  const title = page?.title ?? menuLabel(path) ?? site.name;
  const photos = (page?.gallery ?? []).filter((g) => g.image).map((g, i) => ({ src: g.image as string, alt: g.alt || `${title} 활동 사진 ${i + 1}` }));
  return (
    <PageShell title={title} pathname={path}>
      {removed && <p className="notice">이 부서는 삭제되었습니다. 위쪽 "저장"을 누르면 메뉴에서 사라지고, 되돌리려면 "실행 취소"를 눌러 주세요.</p>}
      {!page ? <p className="muted" data-edit={`setting:page:${slug}`}>준비 중입니다.</p> : (
        <div data-edit={`setting:page:${slug}`}>
          {/* 색 띠는 대메뉴, 탭은 메뉴 이름을 보이므로 입력한 제목이 다를 때만 본문에 보인다 */}
          {page.title !== menuLabel(path) && <h2 className="post-title" data-edit-field="title">{page.title}</h2>}
          {page.video ? (
            // 대표 영상(MP4) > 유튜브 > 사진 순. 사진은 영상 시작 전 표지로도 쓴다
            <div className="ip-hero ip-media" data-edit-field="image imageAlt youtube video autoplay"><HeroVideo src={page.video} poster={page.image} label={page.imageAlt || `${page.title} 대표 영상`} auto={page.autoplay !== false} /></div>
          ) : youtubeId(page.youtube) ? (
            <div className="ip-hero ip-media ip-yt" data-edit-field="image imageAlt youtube video autoplay"><HeroYoutube id={youtubeId(page.youtube)!} label={page.imageAlt || `${page.title} 대표 영상`} auto={page.autoplay !== false} /></div>
          ) : page.image && <div className="ip-hero" data-edit-field="image imageAlt youtube video autoplay"><img src={page.image} alt={page.imageAlt ?? ""} /></div>}
          {(page.tagline || page.verse) && (
            <div className="ip-verse">
              {page.tagline && <h2 data-edit-field="tagline">{page.tagline}</h2>}
              {page.verse && <p data-edit-field="verse verseRef">“{page.verse}”{page.verseRef && <span> — {page.verseRef}</span>}</p>}
            </div>
          )}
          {page.lead && <div className="lead ip-lead" data-edit-field="lead"><RichText text={page.lead} /></div>}
          {page.facts && page.facts.length > 0 && (
            <div className="ip-card" data-edit-field="facts factsTitle">
              {page.factsTitle && <h3>{page.factsTitle}</h3>}
              <dl>{page.facts.map((f, i) => <Fragment key={i}><div><dt>{f.label}</dt><dd>{f.value}</dd></div></Fragment>)}</dl>
            </div>
          )}
          {page.sections && page.sections.length > 0 && (
            <div className="of ip-of" data-edit-field="sections">
              <section className="of-info">
                <div className="of-cards">
                  {page.sections.map((sec, i) => (
                    <article key={i} className="of-card">
                      <span className="of-badge"><LineIcon name={sectionIcon(sec.heading, i)} /></span>
                      {sec.heading && <h3>{sec.heading}</h3>}
                      <Divider />
                      {sec.table && sec.table.head.length > 0 ? (
                        <div className="ip-of-table"><SimpleTable head={sec.table.head} rows={sec.table.rows} /></div>
                      ) : sec.items && sec.items.length > 0 ? (
                        <ul className="ip-of-list">{sec.items.map((t, j) => <li key={j}>{t}</li>)}</ul>
                      ) : null}
                    </article>
                  ))}
                </div>
                <div className="of-band" aria-hidden="true"><Sprig className="l" /><LineIcon name="church" /><Sprig className="r" /></div>
              </section>
            </div>
          )}
          {photos.length > 0 && (
            <section className="ip-gallery" data-edit-field="gallery">
              <h3>Photo Gallery</h3>
              <PhotoSlider photos={photos} label="Photo Gallery" />
            </section>
          )}
        </div>
      )}
    </PageShell>
  );
}
