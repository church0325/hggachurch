type Box = { left: number; top: number; clientLeft?: number; clientTop?: number };

/** 메뉴 밑줄의 자리: 상자(테두리 안쪽) 기준 x·y와 폭. inset = 링크의 좌우 안쪽 여백(밑줄은 글자 폭만) */
export function glideRect(link: { left: number; bottom: number; width: number }, box: Box, inset: number) {
  const left = box.left + (box.clientLeft ?? 0), top = box.top + (box.clientTop ?? 0);
  return { x: Math.round(link.left - left + inset), y: Math.round(link.bottom - top), w: Math.max(0, Math.round(link.width - inset * 2)) };
}

/** 서브 메뉴 점선: 한 칸 6px, 칸 간격 포함 10px(globals.css의 무늬와 같아야 한다) */
export const DASH = { dash: 6, period: 10 };
/** 가운데 한 칸에서 양쪽으로 몇 번 더 늘려야 폭 w를 채우는지(최소 1) */
export const dashSteps = (w: number) => Math.max(1, Math.ceil((w / 2 - DASH.dash / 2) / DASH.period));
