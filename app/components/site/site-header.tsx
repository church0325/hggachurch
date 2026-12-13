import { getSite } from "../../src/db/site";
import { TextSize } from "./text-size";
import { NavGlide } from "./nav-glide";
import { HeaderHeight } from "./header-height";
import { getCurrentUserCached } from "../../src/lib/auth/session";
import { logout } from "../../app/admin/actions";
import { govLinks } from "../../src/lib/gov-links";
import { denominationScale, SPACE_EM } from "../../src/lib/brand";

/** 글자를 하나씩 놓아 줄 폭의 양 끝까지 벌린다(한글은 CSS 양쪽 맞춤이 브라우저마다 달라 쓰지 않는다) */
function Spread({ text, className, style }: { text: string; className?: string; style?: React.CSSProperties }) {
  return <span className={className} style={style}>{Array.from(text).map((c, i) => <span key={i} style={c === " " ? { width: `${SPACE_EM}em` } : undefined}>{c}</span>)}</span>;
}

/** 서버 컴포넌트. PC는 CSS만으로 열리는 드롭다운, 모바일은 <details> 전체 메뉴(스크립트 없이 동작) */
export async function SiteHeader() {
  const { menus, logo, name, denomination, govUrls } = await getSite();
  const gov = govLinks(govUrls);
  const admin = !!(await getCurrentUserCached());
  return (
    <header className="site-header">
      <div className="bar">
        <a href="/" className={denomination ? "brand two" : "brand"} aria-label={denomination ? `${denomination} ${name}` : undefined}>
          {logo ? <img src={logo.src} alt={logo.alt} height={36} /> : null}
          {denomination ? (
            <span className="brand-text" aria-hidden="true">
              <Spread text={denomination} className="brand-denom" style={{ fontSize: `${denominationScale(denomination, name)}em` }} />
              <Spread text={name} />
            </span>
          ) : <span>{name}</span>}
        </a>
        <nav className="pc-nav" aria-label="주 메뉴">
          {menus.map((m) => (
            <div key={m.id} className="nav-item">
              <a href={m.href}>{m.label}</a>
              {m.children && (
                <div className="dropdown">
                  {m.children.map((c) => <a key={c.href} href={c.href}>{c.label}</a>)}
                  <i className="glide" aria-hidden="true" />
                </div>
              )}
            </div>
          ))}
          <i className="glide" aria-hidden="true" />
        </nav>
        <NavGlide />
        <HeaderHeight />
        {/* 오른쪽 위: 노회(안내 페이지) · 총회(새 창). 좁은 화면에서는 ☰ 메뉴 맨 아래로 간다 */}
        <nav className="hdr-links" aria-label="노회·총회">
          {gov.map((l) => <a key={l.href} href={l.href} data-tip={l.tip} aria-label={`${l.label}, ${l.tip}${l.external ? " (새 창)" : ""}`} {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{l.label}</a>)}
        </nav>
        {/* 관리자가 로그인했을 때만: 글자 크기 단추(가 가) 바로 앞에 로그아웃 아이콘 */}
        {admin && (
          <form action={logout} className="hdr-logout">
            <button type="submit" aria-label="로그아웃" title="로그아웃">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></svg>
            </button>
          </form>
        )}
        <TextSize />
        <details className="mobile-nav">
          <summary aria-label="전체 메뉴">☰</summary>
          <nav aria-label="전체 메뉴">
            {menus.map((m) => (
              <div key={m.id} className="m-group">
                <a href={m.href} className="m-top">{m.label}</a>
                {m.children?.map((c) => <a key={c.href} href={c.href} className="m-sub">{c.label}</a>)}
              </div>
            ))}
            <div className="m-group m-sub-gov">
              {gov.map((l) => <a key={l.href} href={l.href} className="m-top" {...(l.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{l.label}{l.external ? " ↗" : ""}</a>)}
            </div>
          </nav>
        </details>
      </div>
    </header>
  );
}
