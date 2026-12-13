import { redirect } from "next/navigation";
import { church } from "../../../src/church";
import { getSetting } from "../../../src/db/content";
import { getSite } from "../../../src/db/site";
import { formatPhone } from "../../../src/lib/phone";
import { getCurrentUser } from "../../../src/lib/auth/session";
import { AdminHead } from "../../../components/admin/admin-head";

export const dynamic = "force-dynamic";
export const metadata = { title: "교회 기본 설정" };

/** 교회 이름·연락처·로고·상단 메뉴. 값은 "페이지 수정" 패널에서 고치고, 이 화면에서 바로 확인한다 */
export default async function Settings() {
  const u = await getCurrentUser();
  if (!u) redirect("/admin/login");
  if (u.mustChangePin) redirect("/admin/change-pin");
  const [site, menus] = await Promise.all([getSite(), getSetting<Record<string, boolean>>("menus")]);
  return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: "/admin", label: "← 관리자 홈" }]} title="교회 기본 설정" />
      <div className="adm-card adm-note"><p>오른쪽 아래의 <strong>“✎ 페이지 수정”</strong> 버튼을 누르면 아래 항목을 고칠 수 있습니다. 고친 내용은 머리글·바닥글에 바로 보이고, “저장”을 눌러야 방문자에게 적용됩니다.</p></div>
      <section className="adm-card" data-edit="setting:site">
        <h2>기본 정보</h2>
        <dl className="where">
          <dt>로고</dt><dd data-edit-field="logo">{site.logo ? <img src={site.logo.src} alt={site.logo.alt} height={48} /> : "(없음)"}</dd>
          <dt>교단명</dt><dd data-edit-field="denomination">{site.denomination || "(없음)"}</dd>
          <dt>교회 이름</dt><dd data-edit-field="name">{site.name}</dd>
          <dt>한 줄 소개</dt><dd data-edit-field="tagline">{site.tagline || "(없음)"}</dd>
          <dt>우편번호</dt><dd data-edit-field="postcode">{site.contact.postcode || "(없음)"}</dd>
          <dt>주소</dt><dd data-edit-field="address">{site.contact.address || "(없음)"}</dd>
          <dt>대표 전화</dt><dd data-edit-field="phone">{formatPhone(site.contact.phone) || "(없음)"}</dd>
          <dt>팩스</dt><dd data-edit-field="fax">{formatPhone(site.contact.fax) || "(없음)"}</dd>
          <dt>이메일</dt><dd data-edit-field="email">{site.contact.email || "(없음)"}</dd>
          <dt>유튜브</dt><dd data-edit-field="youtube">{site.links.youtube || "(없음)"}</dd>
          <dt>밴드</dt><dd data-edit-field="band">{site.links.band || "(없음)"}</dd>
          <dt>설립일</dt><dd data-edit-field="founded">{site.founded || "(없음)"}</dd>
          <dt>로고 설명</dt><dd data-edit-field="logoAlt">{site.logo?.alt || "(없음)"}</dd>
        </dl>
      </section>
      <section className="adm-card" data-edit="setting:menus">
        <h2>상단 메뉴</h2>
        <ul className="adm-menus">
          {church.menus.map((m) => <li key={m.id} data-edit-field={`hide_${m.id}`}>{m.label} — {menus?.[`hide_${m.id}`] === true ? "숨김" : "보임"}</li>)}
          <li data-edit-field="forms_source">노회 서식 사이트 주소 — {site.formsSource ?? "연결 안 함(이 교회 안에서 서식 관리)"}</li>
          <li data-edit-field="gov_presbytery_url">노회 사이트(상단 오른쪽 ‘노회’) — {site.govUrls.presbytery ?? "주소 없음(메뉴에 안 보임)"}</li>
          <li data-edit-field="gov_assembly_url">총회 사이트(상단 오른쪽 ‘총회’) — {site.govUrls.assembly ?? "https://gapck.org(기본)"}</li>
        </ul>
        <p className="muted">메뉴를 숨겨도 그 아래 페이지 주소는 그대로 열립니다(주소를 아는 사람은 볼 수 있음).</p>
      </section>
      <p className="muted">색·글꼴·게시판 구성은 교회 설정 파일에서 정합니다(관리자 화면에서는 바꾸지 않습니다).</p>
    </main>
  );
}
