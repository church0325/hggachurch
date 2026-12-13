import { church, featureOn } from "../../src/church";
import { getPublishedLogo, getSite } from "../../src/db/site";
import { iconVersion } from "../../src/lib/icons";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!featureOn("pwa")) return new Response("Not found", { status: 404 });
  const site = await getSite();
  const v = iconVersion(await getPublishedLogo());
  const manifest = {
    name: site.name, short_name: site.name.length > 12 ? site.name.slice(0, 12) : site.name, description: site.tagline,
    lang: "ko", start_url: "/", scope: "/", display: "standalone",
    theme_color: church.theme.primary, background_color: church.theme.background,
    icons: [
      { src: `/icons/192.png?v=${v}`, sizes: "192x192", type: "image/png", purpose: "any maskable" },
      { src: `/icons/512.png?v=${v}`, sizes: "512x512", type: "image/png", purpose: "any maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "content-type": "application/manifest+json; charset=utf-8", "cache-control": "no-cache" } });
}
