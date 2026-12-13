import { notFound, redirect } from "next/navigation";
import { church, hasBoard } from "../../../../../src/church";
import { getDb } from "../../../../../src/db/client";
import { BOARD_TITLES, getAdminPost, listSermonSeasons, MAX_IMAGES } from "../../../../../src/content/posts";
import type { Db } from "../../../../../src/content/store";
import { getCurrentUser } from "../../../../../src/lib/auth/session";
import { AdminHead } from "../../../../../components/admin/admin-head";
import { PostForm } from "../../../../../components/admin/post-form";
import { getSite } from "../../../../../src/db/site";

export const dynamic = "force-dynamic";
export const metadata = { title: "글 쓰기" };

export default async function EditPost({ params, searchParams }: { params: Promise<{ board: string }>; searchParams: Promise<{ id?: string }> }) {
  const { board } = await params;
  const { id } = await searchParams;
  const u = await getCurrentUser();
  if (!u) redirect("/admin/login");
  if (u.mustChangePin) redirect("/admin/change-pin");
  if (!hasBoard(board)) notFound();
  const found = id ? await getAdminPost((await getDb()) as unknown as Db, board, id) : null;
  if (id && !found) notFound();
  // 말씀나눔: 글을 올릴 때 고르는 예배 구분(하위 메뉴). 메뉴에서 지운 구분은 고를 수 없다
  const services = board === "sermon"
    ? ((await getSite()).menus.find((m) => m.id === "sermon")?.children ?? []).flatMap((c) => { const slug = /\?s=([a-z0-9-]+)$/.exec(c.href)?.[1]; return slug ? [{ slug, label: c.label }] : []; })
    : undefined;
  const seasons = board === "sermon" ? await listSermonSeasons((await getDb()) as unknown as Db) : undefined;
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); // 한국 날짜
  return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: `/admin/board/${board}`, label: `← ${BOARD_TITLES[board] ?? board} 글 목록` }]} title={`${BOARD_TITLES[board] ?? board} ${found ? "글 고치기" : "새 글"}`} />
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
