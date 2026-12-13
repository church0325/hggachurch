import { getOrigin } from "../../src/lib/origin";

export const dynamic = "force-dynamic";

export async function GET() {
  const origin = await getOrigin();
  const body = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
