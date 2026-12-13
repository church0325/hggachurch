import { redirect } from "next/navigation";
import { getDb } from "../../../src/db/client";
import { getSite } from "../../../src/db/site";
import { listAdminForms } from "../../../src/content/forms";
import type { Db } from "../../../src/content/store";
import { getCurrentUser } from "../../../src/lib/auth/session";
import { FORM_CATEGORIES, FORM_EXTS } from "../../../src/lib/forms";
import { AdminHead } from "../../../components/admin/admin-head";
import { DeletePostButton, UnpublishPostButton } from "../../../components/admin/post-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "노회 서식 관리" };

export default async function FormsAdmin() {
  const u = await getCurrentUser();
  if (!u) redirect("/admin/login");
  if (u.mustChangePin) redirect("/admin/change-pin");
  const site = await getSite();
  const on = site.presbytery;
  if (site.formsSource) return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: "/admin", label: "← 관리자 홈" }, ...(on ? [{ href: "/forms", label: "방문자 화면에서 보기" }] : [])]} title="노회 서식 관리" />
      <div className="adm-card adm-note"><p>이 교회는 노회 서식을 <strong>노회 서식 사이트에서 가져옵니다.</strong> 서식 등록·수정·삭제는 노회 서기가 그 사이트에서 합니다. 연결 주소는 <a href="/admin/settings">교회 기본 설정</a>에서 바꿀 수 있습니다.</p></div>
    </main>
  );
  const rows = await listAdminForms((await getDb()) as unknown as Db);
  return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: "/admin", label: "← 관리자 홈" }, ...(on ? [{ href: "/forms", label: "방문자 화면에서 보기" }] : [])]} title="노회 서식 관리" desc={`모두 ${rows.length}건`}>
        <div className="adm-row adm-head-actions">
          <a className="btn" href="/admin/forms/edit">+ 새 서식</a>
          <a className="btn ghost" href="/admin/forms/bulk">여러 개 한꺼번에 올리기</a>
        </div>
      </AdminHead>
      {!on && <div className="adm-card adm-note"><p>지금은 <strong>노회 서식을 사용하지 않는 상태</strong>라 방문자 화면에는 보이지 않습니다. <a href="/admin/settings">교회 기본 설정</a>의 “상단 메뉴”에서 ‘노회 서식 사용’을 켜세요.</p></div>}
      {rows.length === 0 ? <div className="adm-card adm-empty">아직 서식이 없습니다. “+ 새 서식” 또는 “여러 개 한꺼번에 올리기”로 올려 보세요.</div> : FORM_CATEGORIES.map((c) => {
        const list = rows.filter((r) => r.category === c.slug);
        if (!list.length) return null;
        return (
          <section key={c.slug}>
            <h2>{c.full} <small className="muted">{list.length}건</small></h2>
            <ul className="adm-list">
              {list.map((r) => (
                <li key={r.id}>
                  <span className={`ab-status ${r.status}`}>{r.status === "published" ? "게시됨" : "임시저장"}</span>
                  <div className="adm-item"><strong><a href={`/admin/forms/edit?id=${r.id}`}>{r.code} {r.title}</a></strong><span>{FORM_EXTS.map((e) => (r.files.some((f) => f.ext === e) ? e.toUpperCase() : null)).filter(Boolean).join(" · ") || "파일 없음"}</span></div>
                  <a className="btn ghost" href={`/admin/forms/edit?id=${r.id}`} aria-label={`${r.title} 고치기`}>고치기</a>
                  {r.status === "published" && <UnpublishPostButton board="forms" id={r.id} title={r.title} />}
                  <DeletePostButton board="forms" id={r.id} title={r.title} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
