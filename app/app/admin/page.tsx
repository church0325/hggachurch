import { redirect } from "next/navigation";
import { getCurrentUser } from "../../src/lib/auth/session";
import { logout } from "./actions";
import { church, featureOn } from "../../src/church";
import { BOARD_TITLES } from "../../src/content/posts";
import { isGalleryBoard } from "../../src/lib/board-view";
import { getSite } from "../../src/db/site";
import { AdminHead, AdminIcon } from "../../components/admin/admin-head";

const BOARD_DESC: Record<string, string> = { bulletin: "주일 주보 PDF 올리기", news: "교회 소식 알리기", gallery: "행사 사진 올리기", story: "선교 이야기 사진 올리기", sermon: "설교 영상(유튜브 주소) 올리기" };

export const dynamic = "force-dynamic";
export const metadata = { title: "관리자" };

export default async function AdminHome() {
  const presbytery = (await getSite()).presbytery;
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (user.mustChangePin) redirect("/admin/change-pin"); // 초기 번호 상태에서는 관리 화면을 쓸 수 없다
  const site = [
    { href: "/admin/settings", icon: "settings", title: "교회 기본 설정", desc: "이름·연락처·로고·상단 메뉴" },
    ...(featureOn("push") ? [{ href: "/admin/push", icon: "push", title: "알림 보내기", desc: "신청한 휴대폰에 소식 알림" }] : []),
    { href: "/admin/backup", icon: "backup", title: "백업 내려받기", desc: "글·설정·사진을 파일로 보관" },
  ];
  return (
    <main id="main" className="adm">
      <AdminHead title="관리자" desc={`${user.name}님, 환영합니다. 할 일을 골라 주세요.`}>
        <div className="adm-row adm-head-actions">
          <a className="btn ghost" href="/">방문자 화면 보기</a>
          <a className="btn ghost" href="/admin/change-pin">관리자 번호 변경</a>
          <form action={logout}><button className="ghost">로그아웃</button></form>
        </div>
      </AdminHead>

      <p className="adm-hint">왼쪽 메뉴에서 일을 고르세요. 메뉴는 묶음별로 접혀 있고, 묶음 이름을 누르면 펼쳐집니다.</p>

      <h2>글 올리기</h2>
      <ul className="adm-list">
        {church.boards.map((b) => (
          <li key={b}>
            <AdminIcon name={isGalleryBoard(b) ? "gallery" : b} />
            <div className="adm-item"><strong>{BOARD_TITLES[b] ?? b}</strong><span>{BOARD_DESC[b] ?? "글 올리고 고치기"}</span></div>
            <a className="btn" href={`/admin/board/${b}/edit`} aria-label={`${BOARD_TITLES[b] ?? b} 새 글 쓰기`}>+ 새 글</a>
            <a className="btn ghost" href={`/admin/board/${b}`} aria-label={`${BOARD_TITLES[b] ?? b} 글 목록`}>글 목록</a>
          </li>
        ))}
      </ul>

      {presbytery && (
        <>
          <h2>노회 서식</h2>
          <ul className="adm-list">
            <li>
              <AdminIcon name="bulletin" />
              <div className="adm-item"><strong>서식 올리기·고치기</strong><span>한글(hwp·hwpx)·PDF 서식을 올리고 지우기</span></div>
              <a className="btn" href="/admin/forms/edit" aria-label="새 서식 올리기">+ 새 서식</a>
              <a className="btn ghost" href="/admin/forms">서식 목록</a>
              <a className="btn ghost" href="/admin/forms/bulk">여러 개 올리기</a>
            </li>
          </ul>
        </>
      )}

      <h2>사이트 관리</h2>
      <ul className="adm-list">
        {site.map((t) => (
          <li key={t.href}>
            <AdminIcon name={t.icon} />
            <div className="adm-item"><strong>{t.title}</strong><span>{t.desc}</span></div>
            <a className="btn ghost" href={t.href}>열기</a>
          </li>
        ))}
      </ul>

      <h2>페이지 글·사진 고치기</h2>
      <div className="adm-card adm-note">
        <p>인사말·예배안내 같은 화면은 <a href="/">방문자 화면</a>으로 가서 오른쪽 아래 <strong>“✎ 페이지 수정”</strong> 버튼을 눌러 고칩니다.</p>
      </div>
    </main>
  );
}
