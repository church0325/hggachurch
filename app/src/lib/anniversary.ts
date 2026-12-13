/** 설립일("1990" 또는 "1990-05-01")로 한국 날짜 기준 올해 몇 주년인지. 모양이 틀리거나 1년이 안 되면 null */
export function foundedInfo(founded: string | undefined, now: Date = new Date()): { year: number; label: string; anniversary: number | null } | null {
  const m = /^(\d{4})(?:-(\d{2})-(\d{2}))?$/.exec(founded ?? "");
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2] ?? 1), Number(m[3] ?? 1)];
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const k = new Date(now.getTime() + 9 * 3600_000); // 한국 표준시
  const [y, mo, d] = [k.getUTCFullYear(), k.getUTCMonth() + 1, k.getUTCDate()];
  const n = y - year - (mo > month || (mo === month && d >= day) ? 0 : 1);
  return { year, label: m[2] ? `${year}년 ${month}월 ${day}일 설립` : `${year}년 설립`, anniversary: n >= 1 ? n : null };
}

export const kstYear = (now: Date = new Date()) => new Date(now.getTime() + 9 * 3600_000).getUTCFullYear();
