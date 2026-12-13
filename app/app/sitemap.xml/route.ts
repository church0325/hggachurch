import { and, desc, eq, isNull } from "drizzle-orm";
import { church } from "../../src/church";
import { getDb } from "../../src/db/client";
import { posts } from "../../src/db/schema";
import { getSite } from "../../src/db/site";
import { getOrigin } from "../../src/lib/origin";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** 검색엔진용 사이트 지도: 홈 + 보이는 메뉴 주소 + 게시판 목록 + 게시된 글 */
export async function GET() {
  const origin = await getOrigin();
  const { menus } = await getSite();
  const paths = new Set<string>(["/"]);
  for (const m of menus) { paths.add(m.href); m.children?.forEach((c) => paths.add(c.href)); }
  for (const b of church.boards) paths.add(`/${b}`);
  paths.add("/privacy"); paths.add("/terms");
  const urls: { loc: string; lastmod?: string }[] = [...paths].map((p) => ({ loc: origin + p }));
  const db = await getDb();
  for (const b of church.boards) {
    const rows = await db.select({ id: posts.id, updatedAt: posts.updatedAt }).from(posts)
      .where(and(eq(posts.board, b), eq(posts.status, "published"), isNull(posts.deletedAt))).orderBy(desc(posts.date)).limit(500);
    for (const r of rows) urls.push({ loc: `${origin}/${b}/${r.id}`, lastmod: r.updatedAt?.slice(0, 10) });
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(u.loc)}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ""}</url>`).join("\n")}\n</urlset>\n`;
  return new Response(xml, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
