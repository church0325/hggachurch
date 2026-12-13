import { redirect } from "next/navigation";
import { getCurrentUser } from "../../../src/lib/auth/session";
import { ChangePinForm } from "./form";
import { AdminHead } from "../../../components/admin/admin-head";

export const dynamic = "force-dynamic";
export const metadata = { title: "관리자 번호 변경" };

export default async function ChangePinPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  return <main id="main" className="adm narrow"><AdminHead back={user.mustChangePin ? undefined : [{ href: "/admin", label: "← 관리자 홈" }]} title="관리자 번호 변경" /><div className="adm-card"><ChangePinForm forced={user.mustChangePin} /></div></main>;
}
