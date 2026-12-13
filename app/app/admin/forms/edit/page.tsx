import { notFound, redirect } from "next/navigation";
import { getDb } from "../../../../src/db/client";
import { getAdminForm } from "../../../../src/content/forms";
import type { Db } from "../../../../src/content/store";
import { getCurrentUser } from "../../../../src/lib/auth/session";
import { AdminHead } from "../../../../components/admin/admin-head";
import { FormsForm } from "../../../../components/admin/forms-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "노회 서식 올리기" };

export default async function FormEdit({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const u = await getCurrentUser();
  if (!u) redirect("/admin/login");
  if (u.mustChangePin) redirect("/admin/change-pin");
  const { id } = await searchParams;
  const found = id ? await getAdminForm((await getDb()) as unknown as Db, id) : null;
  if (id && !found) notFound();
  return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: "/admin/forms", label: "← 서식 목록" }]} title={found ? "서식 고치기" : "새 서식"} />
      <FormsForm initial={found ? { id: found.id, version: found.version, status: found.status === "published" ? "published" : "draft", title: found.title, category: found.category, code: found.code, note: found.note ?? "", files: found.files } : { title: "", category: "church", code: "", note: "", files: [] }} />
    </main>
  );
}
