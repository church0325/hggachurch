import { redirect } from "next/navigation";
import { getCurrentUser } from "../../../../src/lib/auth/session";
import { AdminHead } from "../../../../components/admin/admin-head";
import { FormsBulk } from "../../../../components/admin/forms-bulk";

export const dynamic = "force-dynamic";
export const metadata = { title: "노회 서식 여러 개 올리기" };

export default async function FormsBulkPage() {
  const u = await getCurrentUser();
  if (!u) redirect("/admin/login");
  if (u.mustChangePin) redirect("/admin/change-pin");
  return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: "/admin/forms", label: "← 서식 목록" }]} title="서식 여러 개 한꺼번에 올리기" desc="파일 이름으로 서식을 자동으로 묶어 올립니다." />
      <FormsBulk />
    </main>
  );
}
