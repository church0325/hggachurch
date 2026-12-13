import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageShell } from "../../../components/site/page-template";
import { hasBoard, infoSlug } from "../../../src/church";
import { InfoPageView, infoMetadata } from "../../../components/site/info-page";
import { getPost, mediaUrl } from "../../../src/db/posts";
import { RichText } from "../../../components/site/rich-text";
import { PhotoLightbox } from "../../../components/site/photo-lightbox";
import { isGalleryBoard, splitDate } from "../../../src/lib/board-view";
import { BoardAdminBar } from "../../../components/admin/board-bar";
import { decodeSermon, sermonThumb } from "../../../src/lib/sermon";
import { youtubeEmbed, youtubeId } from "../../../src/lib/youtube";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ board: string; id: string }> }): Promise<Metadata> {
  const { board, id } = await params;
  const info = infoSlug(`/${board}/${id}`);
  if (info) return infoMetadata(info);
  if (!hasBoard(board)) return {};
  const found = await getPost(board, id);
  if (!found) return {};
  const { post, images } = found;
  const sm = board === "sermon" ? decodeSermon(post.body) : null;
  const smId = youtubeId(sm?.youtube);
  const description = board === "sermon" ? [sm?.season, sm?.scripture, sm?.preacher && `설교 ${sm.preacher}`].filter(Boolean).join(" · ") || undefined : post.summary ?? (post.body ? post.body.replace(/[*\[\]()]/g, "").replace(/\s+/g, " ").slice(0, 120) : undefined);
  const cover = smId ? sermonThumb(smId) : images[0] ? mediaUrl(images[0].thumbKey ?? images[0].key) : undefined;
  return { title: post.title, description, openGraph: { type: "article", title: post.title, description, ...(cover ? { images: [{ url: cover }] } : {}) } };
}

export default async function PostPage({ params, searchParams }: { params: Promise<{ board: string; id: string }>; searchParams: Promise<{ play?: string }> }) {
  const { board, id } = await params;
  const { play } = await searchParams;
  // 이 주소 모양은 게시글이지만, 메뉴의 안내 페이지(/fellowship/kids 등)를 먼저 확인한다
  const info = infoSlug(`/${board}/${id}`);
  if (info) return <InfoPageView slug={info} />;
  if (!hasBoard(board)) notFound();
  const found = await getPost(board, id);
  if (!found) notFound();
  const { post, images, newer, older } = found;
  const d = splitDate(post.date);
  if (board === "sermon") {
    // 말씀나눔: 영상 + 날짜·본문·제목·설교자. 이전/다음은 같은 예배 구분 안에서
    const sm = decodeSermon(post.body);
    const vid = youtubeId(sm?.youtube);
    const svc = sm?.service ? `/sermon?s=${sm.service}` : "/sermon";
    return (
      <PageShell title={post.title} heading={post.title} pathname={svc}>
        <BoardAdminBar board={board} postId={id} />
        {vid ? <div className="sm-player"><iframe src={youtubeEmbed(vid, play === "1")} title={`${post.title} 영상`} loading="lazy" allow="autoplay; accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /></div> : <p className="muted">영상 주소를 확인할 수 없습니다.</p>}
        <p className="sm-facts"><span className="post-date">{d?.full ?? post.date}</span>{sm?.scripture && <span className="sm-tag">{sm.scripture}</span>}{sm?.season && <span className="sm-tag sm-season">{sm.season}</span>}{sm?.preacher && <span>설교 {sm.preacher}</span>}</p>
        <nav className="neighbors" aria-label="이전·다음 글">
          {older ? <a className="nb nb-prev" href={`/sermon/${older.id}`}><small>‹ 이전 영상</small><strong>{older.title}</strong></a> : <span className="nb nb-prev off" aria-hidden><small>‹ 이전 영상</small><strong>없습니다</strong></span>}
          <a className="nb nb-list" href={svc}>목록으로</a>
          {newer ? <a className="nb nb-next" href={`/sermon/${newer.id}`}><small>다음 영상 ›</small><strong>{newer.title}</strong></a> : <span className="nb nb-next off" aria-hidden><small>다음 영상 ›</small><strong>없습니다</strong></span>}
        </nav>
      </PageShell>
    );
  }
  // 주보는 쪽마다 원본을 새 탭으로(지금처럼), 그 밖의 글은 페이지 안 사진 보기
  const bulletinImg = (i: (typeof images)[number], k: number) => (
    <a key={k} href={mediaUrl(i.key)} target="_blank" rel="noopener noreferrer" aria-label={`${i.alt || post.title} 크게 보기`}>
      <img src={mediaUrl(i.key)} alt={i.alt || `${post.title} ${k + 1}쪽`} width={i.width ?? undefined} height={i.height ?? undefined} loading={k === 0 ? "eager" : "lazy"} />
    </a>
  );
  const photos = images.map((i, k) => ({ thumb: mediaUrl(i.thumbKey && isGalleryBoard(board) ? i.thumbKey : i.key), full: mediaUrl(i.key), alt: i.alt || `${post.title} ${k + 1}번째 사진`, width: i.width ?? undefined, height: i.height ?? undefined }));
  return (
    <PageShell title={post.title} heading={post.title} pathname={`/${board}`}>
      <BoardAdminBar board={board} postId={id} />
      {board !== "bulletin" && (
        <p className="post-meta"><span className="post-date">{d?.full ?? post.date}</span>{isGalleryBoard(board) && images.length > 0 && <span className="post-count">사진 {images.length}장</span>}</p>
      )}
      <div className="post-read"><RichText text={post.body ?? undefined} /></div>
      {board === "bulletin" ? <div className="bulletin-pages">{images.map(bulletinImg)}</div> : photos.length > 0 ? <PhotoLightbox photos={photos} title={post.title} layout={isGalleryBoard(board) ? "viewer" : "full"} /> : null}
      <nav className="neighbors" aria-label="이전·다음 글">
        {older ? <a className="nb nb-prev" href={`/${board}/${older.id}`}><small>‹ 이전 글</small><strong>{older.title}</strong></a> : <span className="nb nb-prev off" aria-hidden><small>‹ 이전 글</small><strong>없습니다</strong></span>}
        <a className="nb nb-list" href={`/${board}`}>목록으로</a>
        {newer ? <a className="nb nb-next" href={`/${board}/${newer.id}`}><small>다음 글 ›</small><strong>{newer.title}</strong></a> : <span className="nb nb-next off" aria-hidden><small>다음 글 ›</small><strong>없습니다</strong></span>}
      </nav>
    </PageShell>
  );
}
