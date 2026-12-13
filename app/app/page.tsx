import { firstHeroImage } from "../src/lib/hero-media";
import type { CSSProperties } from "react";
import { hasBoard, visibleQuickLinks } from "../src/church";
import { Hero } from "../components/site/hero";
import { QuickLinks } from "../components/site/quick-links";
import { RecentGallery } from "../components/site/recent-posts";
import { ScrollFx } from "../components/site/scroll-fx";
import { BoardAdminBar } from "../components/admin/board-bar";
import { RichText } from "../components/site/rich-text";
import { getSetting } from "../src/db/content";
import { getSite } from "../src/db/site";
import { HomePosterSection } from "../components/site/home-poster";
import { isEditMode } from "../src/content/mode";
import type { HomePoster } from "../src/lib/poster";
import { signOf } from "../src/lib/greeting-sign";
import { getOrigin, jsonLd } from "../src/lib/origin";
import { listPosts } from "../src/db/posts";

export const dynamic = "force-dynamic"; // 빌드 시에는 D1에 접근할 수 없다(docs/04 S3)

type Greeting = { title: string; signText?: string; signImage?: string; verse?: string; body?: string; bodyImage?: string; bodyImageAlt?: string; name?: string; role?: string; photo?: string };
type Vision = { title?: string; image?: string; items: { title: string; body?: string }[] };

export default async function Home() {
  // 편집 보기에서는 저장 전 초안이 보인다
  const origin = await getOrigin();
  const [site, hero, poster, homeGreeting, legacyGreeting, vision, gallery, quick] = await Promise.all([
    getSite(),
    getSetting<{ title?: string; subtitle?: string; image?: string; images?: { image?: string }[]; youtube?: string; video?: string }>("hero"),
    getSetting<HomePoster>("home-poster"),
    getSetting<Greeting>("home-greeting"),
    getSetting<Greeting>("greeting"), // 옛 설치 호환: 홈 인사말을 한 번도 저장하지 않았을 때만 이어 쓴다(저장하면 완전히 별개)
    getSetting<Vision>("vision"),
    hasBoard("gallery") ? listPosts("gallery", 1).then((r) => r.rows.slice(0, 3)) : Promise.resolve([]),
    getSetting<{ items?: { label: string; href: string }[] }>("quicklinks"),
  ]);

  // 관리자가 저장한 카드가 있으면 그것을, 없으면 설정 파일의 기본값. 설정의 카드 사진은 주소가 같으면 이어 쓴다
  const defaults = visibleQuickLinks();
  const links = quick?.items ? quick.items.map((q) => ({ ...q, image: defaults.find((d) => d.href === q.href)?.image })) : defaults;

  const visionImage = vision?.image ?? firstHeroImage(hero);

  const greeting = homeGreeting ?? legacyGreeting;
  const sign = signOf(greeting ?? {});
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({
        "@context": "https://schema.org", "@type": "Church", name: site.name, url: origin, description: site.tagline,
        ...(site.contact.phone ? { telephone: site.contact.phone } : {}),
        ...(site.contact.address ? { address: { "@type": "PostalAddress", streetAddress: site.contact.address, ...(site.contact.postcode ? { postalCode: site.contact.postcode } : {}), addressCountry: "KR" } } : {}),
        ...(site.logo ? { logo: origin + site.logo.src } : {}),
      }) }} />
      <Hero name={site.name} tagline={site.tagline} content={hero} />
      <QuickLinks links={links} />
      <main id="main" className="home">
        <HomePosterSection poster={poster} editing={await isEditMode()} />
        {greeting && (greeting.title?.trim() || greeting.body?.trim() || greeting.bodyImage || greeting.photo) && (
          <section className={`greeting${greeting.photo ? " with-photo" : ""}`} data-edit="setting:home-greeting">
            <div className="wrap">
              {greeting.photo && <img className="greet-photo" data-reveal data-edit-field="photo" src={greeting.photo} alt={greeting.name ? `${greeting.role ?? ""} ${greeting.name}`.trim() : "인사말 사진"} loading="lazy" />}
              <div className="greet-text" data-reveal style={{ "--i": 1 } as CSSProperties}>
                <h2><span data-edit-field="title">{greeting.title}</span>{greeting.verse && <small className="greet-verse" data-edit-field="verse">[{greeting.verse}]</small>}</h2>
                <div data-edit-field="body"><RichText text={greeting.body} /></div>
                {greeting.bodyImage && <img className="greet-body-img" data-edit-field="bodyImage bodyImageAlt" src={greeting.bodyImage} alt={greeting.bodyImageAlt || "인사말 사진"} loading="lazy" />}
                {(sign.text || sign.image) && <p className="sign">{sign.text && <strong data-edit-field="signText name role">{sign.text}</strong>}{sign.image && <img className="greet-sign-img" data-edit-field="signImage" src={sign.image} alt={sign.text ? `${sign.text} 서명` : "서명"} loading="lazy" />}</p>}
              </div>
            </div>
          </section>
        )}
        {vision && (vision.items?.length ?? 0) > 0 && (
          <section className="vision" data-edit="setting:vision">
            <div className="vision-bg" aria-hidden data-parallax data-edit-field="image" style={visionImage ? { backgroundImage: `url(${visionImage})` } : undefined} />
            <div className="wrap">
              <h2 data-reveal data-edit-field="title">{vision.title ?? "우리의 비전"}</h2>
              <div className="vision-grid" data-edit-field="items">
                {(vision.items ?? []).slice(0, 4).map((v, i) => (
                  <div key={i} className="vision-item" data-reveal style={{ "--i": i } as CSSProperties}><span className="num" aria-hidden>{i + 1}</span><h3>{v.title}</h3>{v.body && <p>{v.body}</p>}</div>
                ))}
              </div>
            </div>
          </section>
        )}
        <div className="wrap">
          {hasBoard("gallery") && <BoardAdminBar board="gallery" />}
          <RecentGallery posts={gallery} />
        </div>
      </main>
      <ScrollFx />
    </>
  );
}
