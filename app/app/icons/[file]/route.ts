import { church, featureOn } from "../../../src/church";
import { getEnv } from "../../../src/db/client";
import { getPublishedLogo } from "../../../src/db/site";
import { ICON_SIZES, iconBytes } from "../../../src/lib/icons";

export const dynamic = "force-dynamic";

/** 탭 아이콘(32)과 설치·알림 아이콘(docs/14). 설치 아이콘은 앱 설치 옵션이 꺼져 있으면 404 */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const size = Number(/^(\d{2,3})\.png$/.exec((await params).file)?.[1]);
  if (!(ICON_SIZES as readonly number[]).includes(size) || (size !== 32 && !featureOn("pwa"))) return new Response("Not found", { status: 404 });
  const png = await iconBytes(size, await getPublishedLogo(), (await getEnv()).MEDIA, church.theme.primary);
  return new Response(png as BodyInit, { headers: { "content-type": "image/png", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });
}
