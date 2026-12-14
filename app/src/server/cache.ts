/** 설정·목록 읽기 횟수를 줄이는 짧은 메모리 캐시(Firestore 무료 읽기 한도 대비). 저장하면 같은 인스턴스는 바로 비운다 */
const TTL_MS = 30_000;
const m = new Map<string, { at: number; v: unknown }>();

export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = m.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.v as T;
  const v = await load();
  m.set(key, { at: Date.now(), v });
  return v;
}
export const clearCache = () => m.clear();
