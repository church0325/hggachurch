import { getSite, groupIn } from "../../src/db/site";
import { getSetting } from "../../src/db/content";
import { bannerEnglish } from "../../src/lib/banner";
import { SUBPAGE_GROUP_IDS, subpagesKey } from "../../src/lib/subpages";
import { FORMS_GROUP } from "../../src/lib/forms";

/**
 * 하위 페이지 공통 틀: 색 띠(대메뉴 이름과 영문 이름, 대메뉴별 배경 사진) + 같은 묶음의 탭. pathname은 현재 페이지의 고정 주소.
 * heading = 본문 맨 위에 둘 제목(글 상세 화면). 있으면 그것이 h1이고 색 띠의 이름은 보통 글이다.
 */
export async function PageShell({ title, pathname, heading, tabs, children }: { title: string; pathname: string; heading?: string; tabs?: { label: string; href: string }[]; children: React.ReactNode }) {
  // 노회 서식(/forms)은 상단 메뉴가 아니라 고정 묶음(색 띠 + 카테고리 탭 8개)
  const group = pathname.startsWith("/forms") ? (tabs ? { ...FORMS_GROUP, children: tabs } : FORMS_GROUP) : groupIn((await getSite()).menus, pathname);
  const banner = group ? await getSetting<{ en?: string; image?: string }>(`banner:${group.id}`) : undefined;
  const image = banner?.image;
  const english = group ? bannerEnglish(group.id, banner?.en) : undefined;
  const name = group?.label ?? title;
  return (
    <main id="main" className="shell">
      <div data-edit={group ? `setting:banner:${group.id}` : undefined} className={`banner${image ? " has-image" : ""}`} style={image ? { backgroundImage: `linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)), url(${image})` } : undefined}>
        <div className="inner">
          {heading ? <p className="banner-title">{name}</p> : <h1 className="banner-title">{name}</h1>}
          {english && <p className="banner-en" lang="en" data-edit-field="en">{english}</p>}
        </div>
      </div>
      <div className="page">
        {group?.children && group.children.length > 1 && (
          <nav className="tabs" aria-label={`${group.label} 하위 메뉴`} data-edit={SUBPAGE_GROUP_IDS.includes(group.id) ? `setting:${subpagesKey(group.id)}` : undefined}>
            {group.children.map((c) => <a key={c.href} href={c.href} aria-current={c.href === pathname ? "page" : undefined}>{c.label}</a>)}
          </nav>
        )}
        <div className="content">
          {heading && <h1 className="post-title">{heading}</h1>}
          {children}
        </div>
      </div>
    </main>
  );
}
