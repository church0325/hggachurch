import { cookies } from "next/headers";
import { cache } from "react";
import { getCurrentUserCached } from "../lib/auth/session";

export const EDIT_COOKIE = "church_edit";

/**
 * 이 요청이 "편집 보기"인지. 쿠키가 있고 로그인한 관리자일 때만 true.
 * 공개 방문자는 쿠키가 없어 DB 조회 없이 바로 false를 받는다.
 */
export const isEditMode = cache(async (): Promise<boolean> => {
  try {
    if ((await cookies()).get(EDIT_COOKIE)?.value !== "1") return false;
    const u = await getCurrentUserCached();
    return !!u && !u.mustChangePin;
  } catch {
    return false; // 요청 밖(빌드 등)에서는 항상 공개 화면
  }
});
