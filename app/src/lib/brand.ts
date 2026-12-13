/** 글자 폭 어림(em): 한글·한자 1, 띄어쓰기 0.3, 그 밖(영문·숫자 등) 0.6 */
export const SPACE_EM = 0.3;
const emWidth = (text: string) => Array.from(text).reduce((w, c) => w + (c === " " ? SPACE_EM : /[ᄀ-ᇿ　-鿿가-힯]/.test(c) ? 1 : 0.6), 0);

/** 교회명 글자 크기에 대한 교단명 글자 크기 비율. 교회명 폭에 들어가게 하되 교회명보다 작고 읽을 수 있는 범위 안 */
export function denominationScale(denomination: string, name: string): number {
  const fit = (emWidth(name) / Math.max(emWidth(denomination), 1)) * 0.97;
  return Math.round(Math.min(0.7, Math.max(0.45, fit)) * 1000) / 1000;
}
