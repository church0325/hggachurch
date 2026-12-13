/**
 * 한 줄 맞춤: 글이 칸(clientW)보다 넓게(scrollW) 그려지면 그 비율만큼 글자 크기를 줄인 값을 돌려준다.
 * 줄일 필요가 없거나 칸 폭을 모르면 null(손대지 않음). 최소 크기(minPx) 밑으로는 내려가지 않는다 — 그때는 CSS가 …로 줄인다.
 */
export function fitFontSize(basePx: number, clientW: number, scrollW: number, minPx: number): number | null {
  if (clientW <= 0 || scrollW <= clientW) return null;
  const fitted = Math.floor((basePx * clientW / scrollW) * 10) / 10; // 소수 첫째 자리 내림(반올림하면 다시 넘칠 수 있다)
  return Math.max(minPx, fitted);
}
