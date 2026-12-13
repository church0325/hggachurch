/**
 * 섬기는 사람들 배열. 구분이 원로목사·당회장·담임목사인 분은 최상단에 따로(번호 순 1→2→3, 하나만 있어도 최상단),
 * 나머지는 구분별로 묶어 처음 나온 순서를 지킨다(구분이 없으면 "섬기는 사람들"). 같은 구분 안에서는 입력 순서.
 */
export const TOP_GROUPS = ["원로목사", "당회장", "담임목사"];
export const DEFAULT_GROUP = "섬기는 사람들";

export function arrangeStaff<T extends { group?: string }>(people: T[]): { top: T[]; groups: [string, T[]][] } {
  const rank = (p: T) => TOP_GROUPS.indexOf(p.group?.trim() ?? "");
  const top = people.filter((p) => rank(p) >= 0).sort((a, b) => rank(a) - rank(b)); // 정렬은 안정적: 같은 구분은 입력 순서
  const groups = new Map<string, T[]>();
  for (const p of people) {
    if (rank(p) >= 0) continue;
    const g = p.group?.trim() || DEFAULT_GROUP;
    groups.set(g, [...(groups.get(g) ?? []), p]);
  }
  return { top, groups: [...groups] };
}
