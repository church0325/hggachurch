/** 관리자 왼쪽 메뉴의 묶음(섹터). 화면 그리기와 분리해 두어 시험할 수 있게 한다 */
export type NavItem = { href: string; label: string; add?: { href: string; label: string } };
export type NavGroup = { id: string; label: string; icon: string; items: NavItem[] };

export function adminNav(o: { boards: string[]; titles: Record<string, string>; push: boolean; presbytery?: boolean }): NavGroup[] {
  return [
    {
      id: "posts", label: "글 올리기", icon: "news",
      items: o.boards.map((b) => ({ href: `/admin/board/${b}`, label: o.titles[b] ?? b, add: { href: `/admin/board/${b}/edit`, label: "+ 새 글" } })),
    },
    ...(o.presbytery ? [{
      id: "presbytery", label: "노회 서식", icon: "presbytery",
      items: [
        { href: "/admin/forms", label: "서식 관리", add: { href: "/admin/forms/edit", label: "+ 새 서식" } },
        { href: "/admin/forms/bulk", label: "여러 개 한꺼번에 올리기" },
      ],
    }] : []),
    {
      id: "site", label: "사이트 관리", icon: "settings",
      items: [
        { href: "/admin/settings", label: "교회 기본 설정" },
        ...(o.push ? [{ href: "/admin/push", label: "알림 보내기" }] : []),
        { href: "/admin/backup", label: "백업 내려받기" },
      ],
    },
    { id: "pages", label: "페이지 고치기", icon: "page", items: [{ href: "/", label: "방문자 화면에서 ✎ 페이지 수정" }] },
    { id: "account", label: "내 계정", icon: "user", items: [{ href: "/admin/change-pin", label: "관리자 번호 변경" }] },
  ];
}

/** 지금 주소가 이 메뉴 항목(또는 그 아래 화면)인가. "/"(방문자 화면)는 관리자 화면이 아니라 맞춤 대상에서 뺀다 */
export const isActive = (pathname: string, href: string) => href !== "/" && (pathname === href || pathname.startsWith(`${href}/`));

/** 지금 화면이 속한 묶음의 id(없으면 null: 관리자 홈 등은 모두 닫힌 채로 둔다) */
export const activeGroup = (pathname: string, groups: NavGroup[]) =>
  groups.find((g) => g.items.some((i) => isActive(pathname, i.href)))?.id ?? null;
