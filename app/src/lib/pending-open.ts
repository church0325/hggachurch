/**
 * 알림을 눌렀을 때 열 주소를 서비스 워커가 잠깐 적어 두고, 열린 화면이 읽어 이동한다.
 * 아이폰 홈 화면 앱은 openWindow의 주소를 무시하고 첫 화면(또는 직전 화면)을 보여 주는 일이 있어 필요하다.
 */
export const PENDING_CACHE = "church-open";
export const PENDING_KEY = "/__open";
export const PENDING_MAX_AGE = 60_000;

/** 아이콘 숫자(배지): 앱을 열기 전까지 받은 알림 수를 같은 저장 칸에 센다 */
export const BADGE_KEY = "/__badge";
export async function clearBadge(store: CacheStorage, nav: { clearAppBadge?: () => Promise<void> }, reg?: { getNotifications?: () => Promise<{ close(): void }[]> }): Promise<void> {
  await (await store.open(PENDING_CACHE)).delete(BADGE_KEY);
  // 안드로이드의 아이콘 숫자는 알림창에 남은 알림을 센 것이라, 알림도 닫아야 사라진다
  for (const n of (await reg?.getNotifications?.()) ?? []) n.close();
  await nav.clearAppBadge?.();
}

/** 사이트 안 경로만 */
export const safePath = (v: unknown): string | null => (typeof v === "string" && /^\/(?![/\\])[^\s\\]*$/.test(v) ? v : null);

/** 적어 둔 주소를 꺼낸다(한 번 읽으면 지운다). 오래된 것은 버린다 */
export async function takePending(store: CacheStorage, now = Date.now()): Promise<string | null> {
  const cache = await store.open(PENDING_CACHE);
  const hit = await cache.match(PENDING_KEY);
  if (!hit) return null;
  await cache.delete(PENDING_KEY);
  const v = (await hit.json().catch(() => null)) as { path?: unknown; at?: number } | null;
  return v && typeof v.at === "number" && now - v.at < PENDING_MAX_AGE ? safePath(v.path) : null;
}
