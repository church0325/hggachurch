/** 파비콘·설치 아이콘 규칙(docs/14). 아이콘 파일 이름은 로고 파일 이름에서 정해진다 */
import { makeIconPng } from "./png";
import { readableOn } from "../church";

export const ICON_SIZES = [32, 180, 192, 512] as const;
/** 가로가 세로의 이 배수를 넘는 로고는 아이콘으로 읽을 수 없어 만들지 않는다 */
const MAX_ASPECT = 1.5;
const LOGO = /^(site\/[A-Za-z0-9_-]{1,100})\.(?:webp|png|jpg)$/;

/** `site/…` 로고 키 → 아이콘 키 목록(로고로 쓸 수 없는 이름이면 빈 목록) */
export function iconKeysOf(siteKey: string): string[] {
  const m = LOGO.exec(siteKey);
  return m ? ICON_SIZES.map((s) => `${m[1]}.icon${s}.png`) : [];
}

export function iconKey(logoPath: string | undefined, size: number): string | null {
  const m = logoPath?.startsWith("/media/") ? LOGO.exec(logoPath.slice("/media/".length)) : null;
  return m ? `${m[1]}.icon${size}.png` : null;
}

/** 주소 뒤에 붙여 로고가 바뀌면 아이콘 주소도 바뀌게 한다 */
export const iconVersion = (logoPath: string | undefined) => /\/media\/site\/([A-Za-z0-9_-]{1,8})/.exec(logoPath ?? "")?.[1] ?? "0";

/** size×size 아이콘에 w×h 로고를 놓는 자리. 탭(32)은 투명 바탕에 꽉 차게, 설치·알림은 흰 바탕 가운데 70% */
export function iconLayout(size: number, w: number, h: number): { x: number; y: number; width: number; height: number; background: string | null } | null {
  if (!w || !h || w / h > MAX_ASPECT) return null;
  const box = size === 32 ? size : size * 0.7;
  const r = box / Math.max(w, h);
  const width = w * r, height = h * r;
  return { x: (size - width) / 2, y: (size - height) / 2, width, height, background: size === 32 ? null : "#ffffff" };
}

export function pngSize(b: Uint8Array): { w: number; h: number } | null {
  if (b.length < 24 || b[0] !== 0x89 || b[1] !== 0x50 || b[2] !== 0x4e || b[3] !== 0x47) return null;
  const v = new DataView(b.buffer, b.byteOffset);
  return { w: v.getUint32(16), h: v.getUint32(20) };
}

/** 저장된 로고의 아이콘, 없으면 대표 색 바탕의 십자가 */
export async function iconBytes(size: number, logoPath: string | undefined, bucket: { get(key: string): Promise<{ body: ReadableStream<Uint8Array> } | null> }, primary: string): Promise<Uint8Array> {
  const key = iconKey(logoPath, size);
  const found = key ? await bucket.get(key) : null;
  return found ? new Uint8Array(await new Response(found.body).arrayBuffer()) : makeIconPng(size, primary, readableOn(primary));
}
