import { cookies } from "next/headers";
import { getCurrentUserCached, SESSION_COOKIE } from "../../src/lib/auth/session";

/** 게시판·글 화면 위에 관리자에게만 보이는 글 관리 바로가기. 방문자 HTML에는 들어가지 않는다 */
export async function BoardAdminBar({ board, postId }: { board: string; postId?: string }) {
  if (!(await cookies()).get(SESSION_COOKIE)) return null;
  const u = await getCurrentUserCached();
  if (!u || u.mustChangePin) return null;
  return (
    <p className="board-bar" role="group" aria-label="관리자 글 관리">
      <a className="btn" href={`/admin/board/${board}/edit`}>+ 새 글 쓰기</a>
      {postId && <a className="btn" href={`/admin/board/${board}/edit?id=${postId}`}>이 글 고치기</a>}
      <a className="btn" href={`/admin/board/${board}`}>글 관리(삭제 등)</a>
      {postId && <a className="btn" href={`/${board}`}>목록으로</a>}
    </p>
  );
}
