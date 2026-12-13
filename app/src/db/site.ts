import { cache } from "react";
import { eq } from "drizzle-orm";
import { getDb } from "./client";
import { siteSettings } from "./schema";
import { church, visibleMenus, type MenuItem } from "../church";
import { getSetting } from "./content";
import { sourceProblem } from "../lib/forms-source";
import { EDITABLE_GROUP_IDS, pathOnly, resolveChildren, SUBPAGE_GROUP_IDS, subpagesKey, type SubpagesValue } from "../lib/subpages";

type SiteSetting = { name?: string; denomination?: string; tagline?: string; postcode?: string; phone?: string; address?: string; fax?: string; email?: string; youtube?: string; band?: string; founded?: string; logo?: string; logoAlt?: string };
type MenusSetting = Record<string, boolean | string | undefined>;

const httpsOnly = (u: string | undefined) => (u && /^https:\/\/[^\s\\]+$/.test(u) ? u : undefined);

/** 교회 이름·소개·연락처·로고·메뉴. 설정 화면에서 고친 값이 설정 파일 값보다 우선한다(편집 보기에서는 저장 전 초안 반영) */
export const getSite = cache(async () => {
  const [s, m] = await Promise.all([getSetting<SiteSetting>("site"), getSetting<MenusSetting>("menus")]);
  const name = s?.name || church.name;
  const logoSrc = s?.logo || church.logo?.src;
  const saved = await Promise.all(SUBPAGE_GROUP_IDS.map(async (id) => [id, await getSetting<SubpagesValue>(subpagesKey(id))] as const));
  const menus: MenuItem[] = visibleMenus()
    .filter((x) => m?.[`hide_${x.id}`] !== true)
    .map((x) => {
      const s = saved.find(([id]) => id === x.id)?.[1];
      if (!x.children || !s) return x;
      const children = resolveChildren(x.id, x.children, s);
      return { ...x, href: children[0]?.href ?? x.href, children };
    });
  return {
    name,
    denomination: s?.denomination?.trim() || undefined,
    tagline: s?.tagline || church.tagline,
    contact: { postcode: s?.postcode || undefined, phone: s?.phone || church.contact?.phone, address: s?.address || church.contact?.address, fax: s?.fax || church.contact?.fax, email: s?.email || church.contact?.email },
    links: { youtube: httpsOnly(s?.youtube || church.links?.youtube), band: httpsOnly(s?.band || church.links?.band) },
    founded: s?.founded || church.founded,
    logo: logoSrc ? { src: logoSrc, alt: s?.logoAlt || church.logo?.alt || name } : undefined,
    menus,
    /** 노회 서식 사용 여부(관리자 "교회 기본 설정"의 상단 메뉴 칸). 기본은 꺼짐 */
    presbytery: false, // new01: 서식 게시판은 쓰지 않는다
    govUrls: { presbytery: httpsOnly(typeof m?.gov_presbytery_url === "string" ? m.gov_presbytery_url.trim() : undefined), assembly: httpsOnly(typeof m?.gov_assembly_url === "string" ? m.gov_assembly_url.trim() : undefined) },
    /** 노회 서식 사이트(forms.json) 주소. 비어 있으면 이 교회 안에서 서식을 관리한다(계약 docs/19 §5.1) */
    formsSource: typeof m?.forms_source === "string" && m.forms_source.trim() && !sourceProblem(m.forms_source.trim()) ? m.forms_source.trim() : undefined,
  };
});

/** 저장(게시)된 로고만. 아이콘은 편집 중 초안을 따르지 않는다 */
export async function getPublishedLogo(): Promise<string | undefined> {
  const row = await (await getDb()).select().from(siteSettings).where(eq(siteSettings.key, "site")).get();
  return (row?.value as SiteSetting | undefined)?.logo || church.logo?.src;
}

/** 현재 주소가 속한 메뉴 묶음(사이드 탭용) */
export const groupIn = (menus: MenuItem[], pathname: string): MenuItem | null =>
  menus.find((x) => x.children?.some((c) => c.href === pathname) || pathOnly(x.href) === pathOnly(pathname))
  // 부서를 지운 직후(저장 전 미리보기 등)에도 그 주소는 같은 묶음의 화면이다 → 색 띠·탭이 그대로 보인다
  ?? menus.find((x) => SUBPAGE_GROUP_IDS.includes(x.id) && pathOnly(pathname).startsWith(`/${x.id}/`))
  ?? null;
