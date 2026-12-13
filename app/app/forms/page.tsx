import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSite } from "../../src/db/site";
import { getDb } from "../../src/db/client";
import { listForms } from "../../src/content/forms";
import type { Db } from "../../src/content/store";
import { FORM_CATEGORIES, categoryBySlug } from "../../src/lib/forms";
import { PageShell } from "../../components/site/page-template";
import { Pagination } from "../../components/site/pagination";
import { FormsList } from "../../components/site/forms-list";
import { LineIcon } from "../../components/site/line-icon";
import { FormsAdminBar } from "../../components/admin/forms-bar";
import { FormsSearch } from "../../components/site/forms-search";
import { FormsListRemote } from "../../components/site/forms-list-remote";
import { listRemote, loadForms, workersCacheStore } from "../../src/lib/forms-source";
import { getCloudflareContext } from "@opennextjs/cloudflare";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "노회 서식" };

const SIZES = [10, 20, 30];

/** 노회 서식 게시판: 카테고리 탭 8개 + 검색 + 표시 개수 + 표 + 쪽 번호. 관리자가 "노회 서식 사용"을 켠 교회만 열린다 */
export default async function FormsPage({ searchParams }: { searchParams: Promise<{ s?: string; q?: string; page?: string; size?: string }> }) {
  const site = await getSite();
  if (!site.presbytery) notFound();
  const sp = await searchParams;
  if (site.formsSource) return <RemoteForms source={site.formsSource} sp={sp} />;
  const cat = categoryBySlug(sp.s) ?? FORM_CATEGORIES[0];
  const q = (sp.q ?? "").trim().slice(0, 40);
  const size = SIZES.find((n) => String(n) === sp.size) ?? 10;
  const { rows, page, pageCount, total } = await listForms((await getDb()) as unknown as Db, { category: q ? undefined : cat.slug, q, page: Number.parseInt(sp.page ?? "1", 10) || 1, size });
  // 검색어가 있으면 8개 카테고리(+원본) 전체에서 찾고, 어느 탭도 강조하지 않는다
  const tabPath = q ? "/forms" : `/forms?s=${cat.slug}`;
  const keepPath = `/forms?s=${cat.slug}`;
  const base = (n: number) => `${keepPath}${q ? `&q=${encodeURIComponent(q)}` : ""}${n !== 10 ? `&size=${n}` : ""}`;
  return (
    <PageShell title="노회" pathname={tabPath}>
      <FormsAdminBar />
      <div className="fm-top">
        <h2 className="fm-h">{q ? "노회 서식 전체" : cat.label}</h2>
        <FormsSearch category={cat.slug} size={size} initial={q} />
      </div>
      <div className="fm-meta">
        <span className="muted">{q ? `‘${q}’ 검색 결과(전체 카테고리) ` : "전체 "}{total}건</span>
        <nav className="sz-tabs" aria-label="한 쪽에 보일 서식 수">
          <span className="muted">표시 개수</span>
          {SIZES.map((n) => <a key={n} href={base(n)} aria-current={size === n ? "true" : undefined}>{n}개</a>)}
        </nav>
      </div>
      {rows.length === 0
        ? <div className="bd-empty"><LineIcon name="newspaper" /><p>{q ? "검색 결과가 없습니다." : "준비 중입니다."}</p></div>
        : <FormsList rows={rows} showCategory={!!q} />}
      <Pagination basePath={base(size)} page={page} pageCount={pageCount} />
    </PageShell>
  );
}

/** 노회 서식 사이트(forms.json)에서 가져오는 교회: 같은 디자인, 데이터만 원격. 읽기 실패는 이 화면 안에서만 알린다(계약 §5.3) */
async function RemoteForms({ source, sp }: { source: string; sp: { s?: string; q?: string; page?: string; size?: string } }) {
  const ctx = await getCloudflareContext({ async: true }).catch(() => undefined);
  const r = await loadForms(source, { store: workersCacheStore(source), defer: ctx ? (p) => ctx.ctx.waitUntil(p) : undefined });
  if (r.state === "unavailable") {
    return (
      <PageShell title="노회" pathname="/forms">
        <FormsAdminBar remote />
        <div className="bd-empty"><LineIcon name="newspaper" /><p>서식 목록을 지금 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p></div>
      </PageShell>
    );
  }
  const cats = r.data.categories;
  const cat = cats.find((c) => c.slug === sp.s) ?? cats[0];
  const q = (sp.q ?? "").trim().slice(0, 40);
  const size = SIZES.find((n) => String(n) === sp.size) ?? 10;
  const { rows, page, pageCount, total } = listRemote(r.data, { category: q ? undefined : cat.slug, q, page: Number.parseInt(sp.page ?? "1", 10) || 1, size });
  const tabPath = q ? "/forms" : `/forms?s=${cat.slug}`;
  const keepPath = `/forms?s=${cat.slug}`;
  const base = (n: number) => `${keepPath}${q ? `&q=${encodeURIComponent(q)}` : ""}${n !== 10 ? `&size=${n}` : ""}`;
  return (
    <PageShell title="노회" pathname={tabPath} tabs={cats.map((c) => ({ label: c.label, href: `/forms?s=${c.slug}` }))}>
      <FormsAdminBar remote />
      <div className="fm-top">
        <h2 className="fm-h">{q ? `${r.data.presbytery.name} 서식 전체` : cat.label}</h2>
        <FormsSearch category={cat.slug} size={size} initial={q} />
      </div>
      <div className="fm-meta">
        <span className="muted">{q ? `‘${q}’ 검색 결과(전체 분류) ` : "전체 "}{total}건</span>
        <nav className="sz-tabs" aria-label="한 쪽에 보일 서식 수">
          <span className="muted">표시 개수</span>
          {SIZES.map((n) => <a key={n} href={base(n)} aria-current={size === n ? "true" : undefined}>{n}개</a>)}
        </nav>
      </div>
      {r.state === "stale" && <p className="muted" role="status">노회 서식 사이트에 연결하지 못해 마지막으로 받은 목록을 보여 드립니다.</p>}
      {rows.length === 0
        ? <div className="bd-empty"><LineIcon name="newspaper" /><p>{q ? "검색 결과가 없습니다." : "준비 중입니다."}</p></div>
        : <FormsListRemote rows={rows} categories={cats} showCategory={!!q} />}
      <Pagination basePath={base(size)} page={page} pageCount={pageCount} />
    </PageShell>
  );
}
