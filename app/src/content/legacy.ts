/** 예전에 저장된 값을 지금 편집 칸 모양으로 잇는다(화면 표시와 편집 패널이 같은 값을 보게) */

/** 히어로: 한 장짜리 `image` → 여러 장 `images`. 이미 `images`가 있으면 예전 `image`는 버린다 */
export function upgradeHero<T extends Record<string, unknown>>(v: T): T {
  if (!("image" in v)) return v;
  const { image, ...rest } = v as Record<string, unknown>;
  const has = Array.isArray(rest.images) && rest.images.length > 0;
  return (has || !image ? rest : { ...rest, images: [{ image }] }) as T;
}
