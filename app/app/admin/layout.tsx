import type { Metadata } from "next";
import { church, featureOn } from "../../src/church";
import { BOARD_TITLES } from "../../src/content/posts";
import { getCurrentUser } from "../../src/lib/auth/session";
import { adminNav } from "../../src/lib/admin-nav";
import { AdminSidebar } from "../../components/admin/admin-sidebar";
import { getSite } from "../../src/db/site";
import { logout } from "./actions";
import "./admin.css";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * 로그인한 관리자에게는 왼쪽 메뉴를 붙여 준다. 로그인 화면과, 처음 번호를 바꿔야 하는 동안(다른 화면으로 못 가는 때)에는 붙이지 않는다.
 * 각 화면의 로그인 확인은 그대로 화면에서 한다(이 메뉴는 길 안내일 뿐 보호 장치가 아니다).
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user || user.mustChangePin) return children;
  const groups = adminNav({ boards: church.boards, titles: BOARD_TITLES, push: featureOn("push"), presbytery: (await getSite()).presbytery });
  return (
    <div className="adm-shell">
      <AdminSidebar groups={groups}>
        <form action={logout} className="adm-side-logout"><button className="ghost">로그아웃</button></form>
      </AdminSidebar>
      <div className="adm-content">{children}</div>
    </div>
  );
}
