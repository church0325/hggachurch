import { redirect } from "next/navigation";

/** 글 관리는 각 게시판 페이지에서 한다(옛 주소는 그쪽으로 보낸다) */
export default async function BoardAdmin({ params }: { params: Promise<{ board: string }> }) {
  const { board } = await params;
  redirect(`/${board}?manage=1`);
}
