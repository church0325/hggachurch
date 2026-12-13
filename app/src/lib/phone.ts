/** 숫자만 남긴다(전화·팩스·우편번호는 "정수만" 저장) */
export const digitsOnly = (s: string | undefined | null): string => (s ?? "").replace(/\D/g, "");

/**
 * 화면에 보일 전화번호 모양. 저장은 숫자만이라(0212345678) 읽기 좋게 하이픈을 넣는다.
 * 02-123-4567 · 031-123-4567 · 010-1234-5678 · 1588-1234. 모양을 모르겠으면 그대로 둔다(이미 - 가 들어 있어도 그대로).
 */
export function formatPhone(raw: string | undefined | null): string {
  const s = (raw ?? "").trim();
  if (!/^\d+$/.test(s)) return s;
  if (/^(15|16|18)\d{6}$/.test(s)) return `${s.slice(0, 4)}-${s.slice(4)}`;
  if (s.startsWith("02")) {
    if (s.length === 9) return `02-${s.slice(2, 5)}-${s.slice(5)}`;
    if (s.length === 10) return `02-${s.slice(2, 6)}-${s.slice(6)}`;
    return s;
  }
  if (/^0\d{2}/.test(s)) {
    if (s.length === 10) return `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`;
    if (s.length === 11) return `${s.slice(0, 3)}-${s.slice(3, 7)}-${s.slice(7)}`;
  }
  return s;
}
