import { notFound, redirect } from "next/navigation";
import { hasBoard } from "../../../../src/church";
import { getDb } from "../../../../src/db/client";
import { BOARD_TITLES, listAdminPosts } from "../../../../src/content/posts";
import type { Db } from "../../../../src/content/store";
import { getCurrentUser } from "../../../../src/lib/auth/session";
import { AdminHead } from "../../../../components/admin/admin-head";
import { DeletePostButton, UnpublishPostButton } from "../../../../components/admin/post-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "글 관리" };

export default async function BoardAdmin({ params }: { params: Promise<{ board: string }> }) {
  const { board } = await params;
  const u = await getCurrentUser();
  if (!u) redirect("/admin/login");
  if (u.mustChangePin) redirect("/admin/change-pin");
  if (!hasBoard(board)) notFound();
  const rows = await listAdminPosts((await getDb()) as unknown as Db, board);
  const title = BOARD_TITLES[board] ?? board;
  return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: "/admin", label: "← 관리자 홈" }, { href: `/${board}`, label: "방문자 화면에서 보기" }]} title={`${title} 글 관리`} desc={`모두 ${rows.length}건`}>
        <a className="btn" href={`/admin/board/${board}/edit`}>+ 새 글 쓰기</a>
      </AdminHead>
      {rows.length === 0 ? <div className="adm-card adm-empty">아직 글이 없습니다. “+ 새 글 쓰기”를 눌러 첫 글을 올려 보세요.</div> : (
        <ul className="adm-list">
          {rows.map((r) => (
            <li key={r.id}>
              <span className={`ab-status ${r.status}`}>{r.status === "published" ? "게시됨" : "임시저장"}</span>
              <div className="adm-item"><strong><a href={`/admin/board/${board}/edit?id=${r.id}`}>{r.title}</a></strong><span>{r.date}</span></div>
              <a className="btn ghost" href={`/admin/board/${board}/edit?id=${r.id}`} aria-label={`${r.title} 고치기`}>고치기</a>
              {r.status === "published" && <UnpublishPostButton board={board} id={r.id} title={r.title} />}
              <DeletePostButton board={board} id={r.id} title={r.title} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
