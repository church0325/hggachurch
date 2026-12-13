import { redirect } from "next/navigation";
import { getCurrentUser } from "../../../src/lib/auth/session";
import { LoginForm } from "./form";
import { AdminHead } from "../../../components/admin/admin-head";

export const dynamic = "force-dynamic";
export const metadata = { title: "관리자 로그인" };

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect(user.mustChangePin ? "/admin/change-pin" : "/admin");
  return <main id="main" className="adm narrow"><AdminHead title="관리자 로그인" desc="교회 관리자만 들어올 수 있습니다." /><div className="adm-card"><LoginForm /></div></main>;
}
