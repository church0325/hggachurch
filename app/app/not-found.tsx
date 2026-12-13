import type { Metadata } from "next";
import { visibleMenus } from "../src/church";

export const metadata: Metadata = { title: "페이지를 찾을 수 없습니다" };

/** 없는 주소(설정에 없는 게시판·지운 글·잘못 친 주소) 공통 화면. 머리글·바닥글은 루트 레이아웃이 그대로 보여 준다 */
export default function NotFound() {
  // 길을 잃은 방문자에게 대메뉴로 가는 길을 보여 준다(꺼진 기능·닫힌 게시판은 visibleMenus가 이미 뺌)
  const menus = visibleMenus().slice(0, 4);
  return (
    <main id="main" className="shell">
      <div className="page">
        <div className="content nf">
          <img className="nf-img" src="/images/404-error-page.webp" alt="404 — 우주 저편의 페이지를 찾았습니다. 하지만 이 페이지는 없습니다. 책 더미 위에서 길을 찾는 소년이 보입니다." width={1376} height={768} />
          <h1 className="nf-title">요청하신 페이지를 찾을 수 없습니다</h1>
          <p className="muted">주소가 바뀌었거나 지워진 페이지일 수 있습니다. 아래에서 다시 찾아보세요.</p>
          <p className="nf-actions">
            <a className="btn" href="/">홈으로 가기</a>
            {menus.map((m) => <a key={m.href} className="btn ghost" href={m.href}>{m.label}</a>)}
          </p>
        </div>
      </div>
    </main>
  );
}
