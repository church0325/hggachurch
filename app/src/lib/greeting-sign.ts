/**
 * 인사말 서명(본문 아래 오른쪽). 본문처럼 글 또는 이미지(또는 둘 다).
 * 서명 글이 있으면 그것, 없고 이미지도 없으면 예전처럼 "직분 이름", 글 없이 이미지만 있으면 이미지만.
 */
export function signOf(g: { signText?: string; signImage?: string; role?: string; name?: string }): { text: string; image: string | undefined } {
  const typed = g.signText?.trim() ?? "";
  const image = g.signImage?.trim() || undefined;
  if (typed) return { text: typed, image };
  if (image) return { text: "", image };
  return { text: `${g.role?.trim() ?? ""} ${g.name?.trim() ?? ""}`.trim(), image: undefined };
}
