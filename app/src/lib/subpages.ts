/**
 * 하위 메뉴를 관리자가 직접 늘리고 줄이는 묶음(지금은 공동체). 메뉴 묶음 id가 여기에 있으면
 * `/<묶음>/<영문 주소>` 가 모두 안내 페이지가 되고, 부서 목록은 설정 `subpages:<묶음>` 에 저장한다.
 * 저장한 적 없으면 설정 파일의 하위 메뉴가 그대로 쓰인다.
 */
export const EDITABLE_GROUP_IDS = ["fellowship"];
/**
 * 하위 메뉴를 관리자가 늘리고 줄이지만, 하위 페이지가 안내 페이지가 아니라 **한 게시판의 예배 구분**인 묶음(말씀나눔).
 * 하위 메뉴 주소는 `/<묶음>?s=<영문 주소>` 이고, 글은 같은 이름의 게시판(`/<묶음>`)에 올린다.
 */
export const CATEGORY_GROUP_IDS = ["sermon"];
/** 하위 메뉴를 관리자가 편집하는 모든 묶음 */
export const SUBPAGE_GROUP_IDS = [...EDITABLE_GROUP_IDS, ...CATEGORY_GROUP_IDS];
export const isCategoryGroup = (groupId: string) => CATEGORY_GROUP_IDS.includes(groupId);
/** 하위 메뉴 주소 만들기 */
export const subHref = (groupId: string, slug: string) => (isCategoryGroup(groupId) ? `/${groupId}?s=${slug}` : `/${groupId}/${slug}`);
/** 주소에서 물음표 뒤(?s=…)를 뗀 고정 주소 */
export const pathOnly = (href: string) => href.split("?")[0];
export const subpagesKey = (groupId: string) => `subpages:${groupId}`;

export type SubpageItem = { label: string; slug: string };
export type SubpagesValue = { items?: SubpageItem[] };
type Child = { label: string; href: string };

const SLUG = /^[a-z0-9-]{1,30}$/;

/** 설정 파일(또는 정리된 메뉴)의 하위 메뉴 주소(`/p/<묶음>/<이름>` 또는 `/<묶음>/<이름>`)에서 부서 목록을 만든다 */
export function itemsFromChildren(groupId: string, children: Child[]): SubpageItem[] {
  const re = isCategoryGroup(groupId) ? new RegExp(`^/${groupId}\\?s=([a-z0-9-]+)$`) : new RegExp(`^(?:/p)?/${groupId}/([a-z0-9-]+)$`);
  return children.flatMap((c) => {
    const m = re.exec(c.href);
    return m ? [{ label: c.label, slug: m[1] }] : [];
  });
}

/** 저장된 부서 목록이 있으면 그것으로, 없으면 설정 파일 하위 메뉴 그대로 */
export function resolveChildren(groupId: string, base: Child[], saved: SubpagesValue | undefined): Child[] {
  if (!saved?.items) return base;
  const out = saved.items.filter((i) => i?.label && SLUG.test(i.slug ?? "")).map((i) => ({ label: i.label, href: subHref(groupId, i.slug) }));
  return out.length > 0 ? out : base;
}
