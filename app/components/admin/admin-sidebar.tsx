"use client";
import { usePathname } from "next/navigation";
import { activeGroup, isActive, type NavGroup } from "../../src/lib/admin-nav";

const ICON: Record<string, string> = {
  news: "M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7",
  settings: "M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4",
  page: "M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  presbytery: "M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18",
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z",
};
const Ico = ({ n }: { n: string }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={ICON[n] ?? ICON.news} /></svg>
);

/**
 * 관리자 왼쪽 메뉴. 묶음(섹터)마다 접고 펼 수 있고 기본은 모두 닫혀 있다.
 * 다만 지금 보고 있는 화면이 속한 묶음은 어디인지 알 수 있게 열어 둔다. 맨 아래(children)에는 로그아웃 단추가 들어간다.
 */
export function AdminSidebar({ groups, children }: { groups: NavGroup[]; children?: React.ReactNode }) {
  const pathname = usePathname();
  const open = activeGroup(pathname, groups);
  return (
    <nav className="adm-side" aria-label="관리자 메뉴">
      <a className="adm-side-home" href="/admin" aria-current={pathname === "/admin" ? "page" : undefined}><Ico n="home" />관리자 홈</a>
      {groups.map((g) => (
        <details key={`${g.id}-${open === g.id}`} className="adm-side-group" open={open === g.id}>
          <summary><Ico n={g.icon} />{g.label}</summary>
          <ul>
            {g.items.map((i) => (
              <li key={i.href}>
                <a href={i.href} aria-current={isActive(pathname, i.href) ? "page" : undefined}>{i.label}</a>
                {i.add && <a className="adm-side-add" href={i.add.href} aria-label={`${i.label} ${i.add.label.replace("+ ", "")}`}>{i.add.label}</a>}
              </li>
            ))}
          </ul>
        </details>
      ))}
      {children}
    </nav>
  );
}
