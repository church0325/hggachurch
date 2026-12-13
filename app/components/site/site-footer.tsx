import { cookies } from "next/headers";
import { featureOn } from "../../src/church";
import { getEnv } from "../../src/db/client";
import { getSite } from "../../src/db/site";
import { foundedInfo, kstYear } from "../../src/lib/anniversary";
import { formatPhone } from "../../src/lib/phone";
import { getCurrentUserCached, SESSION_COOKIE } from "../../src/lib/auth/session";
import { PushToggle } from "./push-toggle";

/** 3단 바닥글: 왼쪽 교회 정보 · 가운데 로고와 설립 · 오른쪽 메뉴와 SNS, 아래 줄에 약관·관리자·저작권. 휴대폰에서는 로고 → 정보 → 메뉴 순 */
export async function SiteFooter() {
  const { name, contact, links, founded, logo, menus } = await getSite();
  const vapid = featureOn("push") ? (await getEnv()).VAPID_PUBLIC_KEY : undefined;
  const user = (await cookies()).get(SESSION_COOKIE) ? await getCurrentUserCached() : null;
  const since = foundedInfo(founded);
  const year = kstYear();
  return (
    <footer className="site-footer">
      <div className={`f-wrap${user ? " admin" : ""}`}>
        <div className="f-cols">
          <div className="f-brand">
            {logo && <img src={logo.src} alt="" height={56} />}
            <p className="f-name">{name}</p>
            {since && <p className="f-sub">{since.label}</p>}
            {since?.anniversary && <p className="f-sub">제 {since.anniversary} 주년</p>}
          </div>
          <div className="f-info">
            {(contact.address || contact.postcode) && <p>{contact.postcode && <>({contact.postcode}) </>}{contact.address}</p>}
            {(contact.phone || contact.fax) && (
              <p>
                {contact.phone && <>전화 <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>{formatPhone(contact.phone)}</a></>}
                {contact.phone && contact.fax && " · "}
                {contact.fax && <>팩스 {formatPhone(contact.fax)}</>}
              </p>
            )}
            {contact.email && <p>이메일 <a href={`mailto:${contact.email}`}>{contact.email}</a></p>}
          </div>
          <div className="f-links">
            <nav aria-label="바닥글 메뉴">{menus.map((m) => <a key={m.id} href={m.href}>{m.label}</a>)}</nav>
            {(links.youtube || links.band) && (
              <div className="f-sns">
                {links.youtube && (
                  <a href={links.youtube} target="_blank" rel="noopener noreferrer" aria-label="유튜브" className="yt">
                    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path fill="currentColor" d="M8 5v14l11-7z" /></svg>
                  </a>
                )}
                {links.band && <a href={links.band} target="_blank" rel="noopener noreferrer" aria-label="네이버 밴드" className="band"><span aria-hidden>b</span></a>}
              </div>
            )}
            {vapid && <PushToggle publicKey={vapid} />}
          </div>
        </div>
        <div className="f-bottom">
          <nav aria-label="법적 안내">
            <a href="/terms">이용약관</a>
            <a href="/privacy">개인정보처리방침</a>
            <a className="f-admin" href={user ? "/admin" : "/admin/login"}>{user ? "관리자 페이지" : "관리자"}</a>
          </nav>
          <p>© {since && since.year < year ? `${since.year}–${year}` : year} {name}. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
