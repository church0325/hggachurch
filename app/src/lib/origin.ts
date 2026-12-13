import { headers } from "next/headers";

/** 지금 요청이 들어온 사이트 주소(https://host). 도메인을 설정에 따로 적지 않아도 되게 요청에서 읽는다 */
export async function getOrigin(): Promise<string> {
  const h = await headers();
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "localhost").split(",")[0].trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\]|[^:]*\.local)(:\d+)?$/.test(host);
  const proto = (h.get("x-forwarded-proto") ?? (local ? "http" : "https")).split(",")[0].trim();
  return `${proto === "http" && !local ? "https" : proto}://${host}`;
}

/** JSON-LD를 <script>에 안전하게 넣기 위해 `<`를 이스케이프 */
export const jsonLd = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");
