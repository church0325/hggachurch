import { redirect } from "next/navigation";

/** 글쓰기는 각 게시판 페이지에서 한다(옛 주소는 그쪽으로 보낸다) */
export default async function EditPost({ params, searchParams }: { params: Promise<{ board: string }>; searchParams: Promise<{ id?: string }> }) {
  const { board } = await params;
  const { id } = await searchParams;
  redirect(`/${board}?write=1${id ? `&id=${encodeURIComponent(id)}` : ""}`);
}
