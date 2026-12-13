import { cookies } from "next/headers";
import { isEditMode } from "../../src/content/mode";
import { getCurrentUserCached, SESSION_COOKIE } from "../../src/lib/auth/session";
import { EditUi } from "./edit-ui";

/** 로그인한 관리자에게만 "페이지 수정" 버튼·패널을 붙인다. 방문자 HTML에는 아무것도 들어가지 않는다 */
export async function AdminUi() {
  if (!(await cookies()).get(SESSION_COOKIE)) return null;
  const u = await getCurrentUserCached();
  if (!u || u.mustChangePin) return null;
  return <EditUi editing={await isEditMode()} />;
}
