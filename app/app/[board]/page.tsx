import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSite } from "../../src/db/site";
import { EDITABLE_GROUP_IDS } from "../../src/lib/subpages";
import { PageShell } from "../../components/site/page-template";
import { Pagination } from "../../components/site/pagination";
import { hasBoard } from "../../src/church";
import { listPosts, listYears, mediaUrl } from "../../src/db/posts";
import { LineIcon } from "../../components/site/line-icon";
import { NewsFeed } from "../../components/site/news-list";
import { GalleryGrid } from "../../components/site/gallery-grid";
import { SermonGrid } from "../../components/site/sermon-grid";
import { SermonSearch } from "../../components/site/sermon-search";
import { YearTabs } from "../../components/site/year-tabs";
import { PageSizeTabs } from "../../components/site/page-size-tabs";
import { boardQuery, isGalleryBoard, parseSize, parseYear } from "../../src/lib/board-view";
import { BoardAdminBar } from "../../components/admin/board-bar";
import { BoardManage, BoardWrite } from "../../components/admin/board-editor";
import { BOARD_TITLES } from "../../src/content/posts";

/** 2026-11-29 → "11월 29일" (주보 카드에는 월·일만 보인다) */
const monthDay = (d: string) => { const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(d); return m ? `${+m[1]}월 ${+m[2]}일` : d; };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ board: string }> }): Promise<Metadata> {
  const { board } = await params;
  return hasBoard(board) ? { title: BOARD_TITLES[board] ?? board } : {};
}

export default async function BoardPage({ params, searchParams }: { params: Promise<{ board: string }>; searchParams: Promise<{ page?: string; year?: string; size?: string; s?: string; q?: string; write?: string; manage?: string; id?: string }> }) {
  const { board } = await params;
  if (EDITABLE_GROUP_IDS.includes(board)) {
    // 공동체 첫 화면: 지금 있는 첫 부서로 보낸다(부서를 늘리고 줄여도 이 주소는 항상 열린다)
    const first = (await getSite()).menus.find((m) => m.id === board)?.children?.[0]?.href;
    if (first) redirect(first);
  }
  if (!hasBoard(board)) notFound(); // 설정에 없는 게시판 주소는 없는 페이지
  const sp = await searchParams;
  // 글쓰기·글 관리는 이 페이지 주소에서(관리자만). ?write=1 새 글 · ?write=1&id= 고치기 · ?manage=1 목록·내리기·삭제
  if (sp.write) return <BoardWrite board={board} id={sp.id} />;
  if (sp.manage) return <BoardManage board={board} />;
  const pageNo = Number.parseInt(sp.page ?? "1", 10) || 1;
  const filtered = board !== "bulletin"; // 주보는 연도 탭 없이 지금처럼
  // 말씀나눔: 하위 메뉴(예배 구분) 하나를 골라 그 구분의 영상만 보인다(?s=). 없거나 모르는 값이면 첫 구분
  const isSermon = board === "sermon";
  let service: string | undefined;
  if (isSermon) {
    const slugs = ((await getSite()).menus.find((m) => m.id === "sermon")?.children ?? []).flatMap((c) => /\?s=([a-z0-9-]+)$/.exec(c.href)?.[1] ?? []);
    service = sp.s && slugs.includes(sp.s) ? sp.s : slugs[0];
  }
  const q = isSermon ? (sp.q ?? "").trim().slice(0, 40) : "";
  const tabPath = service ? `/${board}?s=${service}` : `/${board}`; // 하위 메뉴 탭 강조용(검색어 없는 주소)
  const boardPath = tabPath + (q ? `${service ? "&" : "?"}q=${encodeURIComponent(q)}` : ""); // 연도 탭·쪽 번호 링크(검색어 유지)
  const yearTabs = filtered && !isSermon; // 말씀나눔은 연도 탭 없이 전체를 최신순으로
  const years = yearTabs ? await listYears(board, service) : [];
  const year = parseYear(sp.year, years);
  // 글 수 선택(10·20·30)은 교회소식 같은 글 목록에만. 갤러리·주보는 칸 수가 정해져 있다
  const sized = filtered && !isGalleryBoard(board) && !isSermon;
  const size = sized ? parseSize(sp.size) : undefined;
  const { rows, page, pageCount, total } = await listPosts(board, pageNo, year, size, service, q);
  const base = boardQuery(boardPath, { year, size });
  return (
    <PageShell title={BOARD_TITLES[board] ?? board} pathname={tabPath}>
      <BoardAdminBar board={board} />
      {isSermon && <SermonSearch initial={q} total={q ? total : undefined} />}
      {yearTabs && <YearTabs basePath={boardPath} years={years} active={year} size={size} />}
      {sized && size && <PageSizeTabs basePath={`/${board}`} year={year} size={size} />}
      {rows.length === 0 ? <div className="bd-empty"><LineIcon name={isGalleryBoard(board) ? "images" : "newspaper"} /><p>{year ? `${year}년에 올라온 글이 없습니다.` : isSermon ? (q ? "검색 결과가 없습니다." : "준비 중입니다.") : "아직 올라온 글이 없습니다."}</p></div> : isSermon ? (
        <SermonGrid rows={rows} />
      ) : isGalleryBoard(board) ? (
        <GalleryGrid board={board} rows={rows} />
      ) : board === "bulletin" ? (
        <div className="bl-grid">
          {rows.map((r, i) => {
            const key = r.thumbKey ?? r.coverKey;
            const img = key ? <img src={mediaUrl(key)} alt="" loading={i < 4 ? "eager" : "lazy"} width={300} height={420} /> : <div className="bl-ph" aria-hidden />;
            return page === 1 && i === 0 ? (
              <a key={r.id} href={`/bulletin/${r.id}`} className="bl-latest">
                {img}
                <div className="bl-info">
                  <span className="bl-badge">이번 주 주보</span>
                  <strong className="bl-date">{monthDay(r.date)}</strong>
                  <span className="bl-btn">주보 보기 →</span>
                </div>
              </a>
            ) : (
              <a key={r.id} href={`/bulletin/${r.id}`} className="bl-card">
                {img}
                <strong>{monthDay(r.date)}</strong>
              </a>
            );
          })}
        </div>
      ) : (
        <NewsFeed board={board} rows={rows} withFeature={page === 1} />
      )}
      <Pagination basePath={base} page={page} pageCount={pageCount} />
    </PageShell>
  );
}
