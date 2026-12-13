/** 글 쓰기·고치기 화면의 단추 구성과 저장 뒤 흐름 */

export const TOAST_MS = 2000;

/** 게시된 글을 고칠 때는 '고쳐서 게시하기' 하나(내리기는 글 관리 목록). 새 글·임시저장 글은 게시하기 + 임시저장 */
export function postButtons(o: { id?: string; status: "draft" | "published" }) {
  const editingPublished = !!o.id && o.status === "published";
  return { publishLabel: editingPublished ? "고쳐서 게시하기" : "게시하기", showDraft: !editingPublished };
}

/** 저장이 성공한 뒤: 알릴 말과 이동할 곳(게시하면 방문자 상세 화면, 임시저장은 머문다) */
export function afterSave(board: string, id: string, status: "draft" | "published"): { text: string; to: string | null } {
  return status === "published"
    ? { text: "게시했습니다. 방문자 화면으로 이동합니다.", to: `/${board}/${encodeURIComponent(id)}` }
    : { text: "임시저장했습니다. 방문자에게는 아직 보이지 않습니다.", to: null };
}

/** 고른 파일들을 순서대로 처리할 계획: 사진(image/*)·PDF(pdfEnabled일 때만), 그 밖은 건너뛴다 */
export function planUploads(files: { name: string; type: string }[], pdfEnabled: boolean): { items: { index: number; kind: "image" | "pdf" }[]; skipped: string[] } {
  const items: { index: number; kind: "image" | "pdf" }[] = [];
  const skipped: string[] = [];
  files.forEach((f, index) => {
    if (f.type.startsWith("image/")) items.push({ index, kind: "image" });
    else if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) { if (pdfEnabled) items.push({ index, kind: "pdf" }); else skipped.push(f.name); }
    else skipped.push(f.name);
  });
  return { items, skipped };
}
