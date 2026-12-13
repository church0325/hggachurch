/** Web Crypto 기반 토큰·해시 (Workers와 Node 모두에서 동작) */
const encoder = new TextEncoder();

const toHex = (buf: ArrayBuffer | Uint8Array) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** 쿠키용 무작위 토큰 (256비트) */
export const randomToken = () => toBase64Url(crypto.getRandomValues(new Uint8Array(32)));

/** pepper를 섞은 SHA-256 hex. DB가 유출돼도 세션 토큰을 되찾기 어렵게 한다 */
export async function hashSecret(value: string, pepper: string): Promise<string> {
  return toHex(await crypto.subtle.digest("SHA-256", encoder.encode(`${pepper}:${value}`)));
}

/** 길이가 같은 문자열의 상수 시간 비교 */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export { toHex };
