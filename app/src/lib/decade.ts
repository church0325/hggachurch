import { decadeOf } from "../text";

/** 연도들에서 연대 목록(최신 연대부터, 중복 없이) */
export function decadesOf(years: string[]): string[] {
  const set = [...new Set(years.map(decadeOf))];
  const n = (d: string) => (parseInt(d, 10) || -1);
  return set.sort((a, b) => n(b) - n(a));
}

/** 처음 보일 연대 탭: 주소의 값이 목록에 있으면 그것, 아니면 가장 최근 연대(목록이 비면 빈 글) */
export const pickDecade = (decades: string[], wanted?: string): string => (wanted && decades.includes(wanted) ? wanted : (decades[0] ?? ""));
