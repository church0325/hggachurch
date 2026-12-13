import { PageShell } from "../../components/site/page-template";
import { getSetting } from "../../src/db/content";
import { getSite } from "../../src/db/site";
import { defaultGreeting } from "../../src/lib/greeting-default";
import { RichText } from "../../components/site/rich-text";
import { signOf } from "../../src/lib/greeting-sign";
import { FitLine } from "../../components/site/fit-line";

export const dynamic = "force-dynamic";
export const metadata = { title: "인사말" };

type Greeting = { title: string; signText?: string; signImage?: string; verse?: string; body?: string; bodyImage?: string; bodyImageAlt?: string; name?: string; role?: string; photo?: string };

export default async function About() {
  const [g, about, site] = await Promise.all([getSetting<Greeting>("greeting"), getSetting<{ title: string; body: string }>("about"), getSite()]);
  const fallback = defaultGreeting(site.name);
  const written = (g?.body ?? about?.body ?? "").trim() !== "";
  // 글도 사진도 없으면 기본 인사말(고정 문구). 글 없이 사진만 올렸으면 사진이 본문 영역을 채운다
  const imageOnly = !written && !!g?.bodyImage;
  const title = g?.title ?? about?.title ?? fallback.title;
  const body = written ? (g?.body ?? about?.body ?? "") : imageOnly ? "" : fallback.body;
  const role = g?.role?.trim();
  const sign = signOf(g ?? {});
  return (
    <PageShell title="인사말" pathname="/about">
      <div data-edit="setting:greeting">
          <h2 className="greet-heading">{role ? `${role} 인사말` : "인사말"}</h2>
          <div className={`greet-page${g?.photo ? "" : " no-photo"}`}>
            {g?.photo && <img className="greet-photo" data-edit-field="photo" src={g.photo} alt={g.name ? `${role ?? ""} ${g.name}`.trim() : "인사말 사진"} />}
            <div className="greet-main">
              <FitLine className="greet-title"><span data-edit-field="title">{title}</span>{g?.verse && <span className="greet-verse" data-edit-field="verse">[{g.verse}]</span>}</FitLine>
              {body && <div className="greet-body" data-edit-field="body"><RichText text={body} /></div>}
              {g?.bodyImage && <img className={imageOnly ? "greet-body-img greet-only-img" : "greet-body-img"} data-edit-field="bodyImage bodyImageAlt" src={g.bodyImage} alt={g.bodyImageAlt || "인사말 사진"} />}
              {(sign.text || sign.image) && (
                <div className="greet-sign">
                  {sign.text && <span data-edit-field="signText name role">{sign.text}</span>}
                  {sign.image && <img className="greet-sign-img" data-edit-field="signImage" src={sign.image} alt={sign.text ? `${sign.text} 서명` : "서명"} />}
                </div>
              )}
            </div>
          </div>
      </div>
    </PageShell>
  );
}
