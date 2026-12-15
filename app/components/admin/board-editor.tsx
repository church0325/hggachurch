import { notFound, redirect } from "next/navigation";
import { church, hasBoard } from "../../src/church";
import { getDb } from "../../src/db/client";
import { BOARD_TITLES, getAdminPost, listAdminPosts, listSermonSeasons, MAX_IMAGES } from "../../src/content/posts";
import { getCurrentUser } from "../../src/lib/auth/session";
import { getSite } from "../../src/db/site";
import { AdminHead } from "./admin-head";
import { DeletePostButton, PostForm, UnpublishPostButton } from "./post-form";
import "../../app/admin/admin.css"; // 관리자 화면 모양(모두 main.adm 아래로 한정되어 방문자 화면에는 영향이 없다)

/** 게시판 주소 자체에서 글을 쓰고 관리하는 화면(/news?write=1 · ?write=1&id=… · ?manage=1). 관리자만 열린다 */
async function requireAdmin(board: string) {
  const u = await getCurrentUser();
  if (!u) redirect("/admin/login");
  if (u.mustChangePin) redirect("/admin/change-pin");
  if (!hasBoard(board)) notFound();
  return u;
}

export async function BoardWrite({ board, id }: { board: string; id?: string }) {
  await requireAdmin(board);
  const found = id ? await getAdminPost(await getDb(), board, id) : null;
  if (id && !found) notFound();
  // 말씀나눔: 글을 올릴 때 고르는 예배 구분(하위 메뉴). 메뉴에서 지운 구분은 고를 수 없다
  const services = board === "sermon"
    ? ((await getSite()).menus.find((m) => m.id === "sermon")?.children ?? []).flatMap((c) => { const slug = /\?s=([a-z0-9-]+)$/.exec(c.href)?.[1]; return slug ? [{ slug, label: c.label }] : []; })
    : undefined;
  const seasons = board === "sermon" ? await listSermonSeasons(await getDb()) : undefined;
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
  const title = BOARD_TITLES[board] ?? board;
  return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: `/${board}`, label: `← ${title} 페이지로` }, { href: `/${board}?manage=1`, label: "글 관리" }]} title={`${title} ${found ? "글 고치기" : "새 글"}`} />
      <PostForm
        board={board}
        maxImages={MAX_IMAGES[board] ?? 20}
        altRequired={board !== "bulletin"}
        services={services}
        seasons={seasons}
        pdf={board === "bulletin" || board === "news" ? { width: church.bulletin?.pageWidth ?? 1600, quality: church.bulletin?.quality ?? 0.75, maxPages: church.bulletin?.maxPages ?? 8 } : undefined}
        initial={found ? { id: found.post.id, version: found.post.version, status: found.post.status === "published" ? "published" : "draft", title: found.post.title, date: found.post.date, summary: found.post.summary ?? "", body: found.post.body ?? "", images: found.images } : { title: "", date: today, summary: "", body: "", images: [] }}
      />
    </main>
  );
}

export async function BoardManage({ board }: { board: string }) {
  await requireAdmin(board);
  const rows = await listAdminPosts(await getDb(), board);
  const title = BOARD_TITLES[board] ?? board;
  const edit = (id: string) => `/${board}?write=1&id=${id}`;
  return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: `/${board}`, label: `← ${title} 페이지로` }, { href: "/admin", label: "관리자 홈" }]} title={`${title} 글 관리`} desc={`모두 ${rows.length}건`}>
        <a className="btn" href={`/${board}?write=1`}>+ 새 글 쓰기</a>
      </AdminHead>
      {rows.length === 0 ? <div className="adm-card adm-empty">아직 글이 없습니다. “+ 새 글 쓰기”를 눌러 첫 글을 올려 보세요.</div> : (
        <ul className="adm-list">
          {rows.map((r) => (
            <li key={r.id}>
              <span className={`ab-status ${r.status}`}>{r.status === "published" ? "게시됨" : "임시저장"}</span>
              <div className="adm-item"><strong><a href={edit(r.id)}>{r.title}</a></strong><span>{r.date}</span></div>
              <a className="btn ghost" href={edit(r.id)} aria-label={`${r.title} 고치기`}>고치기</a>
              {r.status === "published" && <UnpublishPostButton board={board} id={r.id} title={r.title} />}
              <DeletePostButton board={board} id={r.id} title={r.title} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
