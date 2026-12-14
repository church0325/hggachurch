let last = 0;
/** 지금 시각(ISO). 같은 프로세스 안에서는 항상 앞서 나간 값보다 커서 정렬 순서가 흔들리지 않는다 */
export function stamp(): string {
  last = Math.max(Date.now(), last + 1);
  return new Date(last).toISOString();
}
/** Firestore 문서 id 로 쓸 수 있게 `/` 를 바꾼다 */
export const docId = (key: string) => key.replaceAll("/", "~");
export const newId = () => crypto.randomUUID();
