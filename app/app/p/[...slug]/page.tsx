import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { InfoPageView, infoMetadata } from "../../../components/site/info-page";
import { infoHref } from "../../../src/church";

export const dynamic = "force-dynamic";

/** 메뉴에 없는 안내 페이지의 주소. 메뉴에 있는 것은 새 주소 `/<대>/<소>` 로 보낸다 */
const SLUG = /^[a-z0-9-]+$/;
const valid = (slug: string[]) => slug.length <= 3 && slug.every((s) => SLUG.test(s));

export async function generateMetadata({ params }: { params: Promise<{ slug: string[] }> }): Promise<Metadata> {
  const { slug } = await params;
  return valid(slug) ? infoMetadata(slug.join("/")) : {};
}

export default async function Page({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  if (!valid(slug)) notFound();
  const name = slug.join("/");
  if (name === "presbytery") permanentRedirect("/forms"); // 예전 임시 주소(노회 안내 페이지) → 서식 게시판
  if (infoHref(name) !== `/p/${name}`) permanentRedirect(infoHref(name));
  return <InfoPageView slug={name} />;
}
