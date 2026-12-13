import { cookies } from "next/headers";
import { getCurrentUserCached, SESSION_COOKIE } from "../../src/lib/auth/session";

/** 노회 서식 화면 위에 관리자에게만 보이는 바로가기. 방문자 HTML에는 들어가지 않는다 */
export async function FormsAdminBar({ remote }: { remote?: boolean } = {}) {
  if (!(await cookies()).get(SESSION_COOKIE)) return null;
  const u = await getCurrentUserCached();
  if (!u || u.mustChangePin) return null;
  if (remote) return <p className="board-bar" role="note">이 교회의 노회 서식은 노회 서식 사이트에서 관리합니다. <a href="/admin/settings">연결 설정</a></p>;
  return (
    <p className="board-bar" role="group" aria-label="관리자 서식 관리">
      <a className="btn" href="/admin/forms/edit">+ 새 서식</a>
      <a className="btn" href="/admin/forms/bulk">여러 개 한꺼번에 올리기</a>
      <a className="btn" href="/admin/forms">서식 관리(고치기·삭제)</a>
    </p>
  );
}
