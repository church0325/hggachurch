/** 사진 업로드 검사(서버). 브라우저가 이미 줄여서 보내지만 서버는 믿지 않고 내용을 직접 확인한다 */
export const MAX_UPLOAD = 3 * 1024 * 1024;
/** 대표 영상(MP4)은 브라우저가 줄이지 않고 그대로 올라온다. 서버(워커) 메모리를 생각해 25MB까지 */
export const MAX_VIDEO = 25 * 1024 * 1024;
/** MP4(ISO 미디어) 파일은 4~8번째 바이트가 "ftyp" */
export function sniffMp4(b: Uint8Array): boolean {
  return b.length > 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
}
export type Sniffed = { ext: "webp" | "jpg" | "png"; mime: string };

export function sniffImage(b: Uint8Array): Sniffed | null {
  const at = (i: number, s: string) => s.split("").every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b.length > 12 && at(0, "RIFF") && at(8, "WEBP")) return { ext: "webp", mime: "image/webp" };
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: "jpg", mime: "image/jpeg" };
  if (b.length > 8 && b[0] === 0x89 && at(1, "PNG") && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return { ext: "png", mime: "image/png" };
  return null;
}

export async function sha256Hex(b: ArrayBuffer): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", b)), (x) => x.toString(16).padStart(2, "0")).join("");
}

/** 내용이 같으면 같은 이름(중복 저장·덮어쓰기 사고 방지) */
export const siteKey = (sha: string, ext: string) => `site/${sha.slice(0, 32)}.${ext}`;
