/**
 * 데이터 저장소 계약. 앱 코드는 Firestore를 직접 부르지 않고 이 인터페이스만 쓴다.
 * 구현: firestore-store.ts(운영·에뮬레이터), memory-store.ts(시험).
 * 문서는 `컬렉션/id` 하나이며 값은 JSON 호환(문자열·숫자·불리언·null·배열·객체·Date)이다.
 */
export type Doc = Record<string, any> & { id: string };
export type Data = Record<string, unknown>;
export type Where = [field: string, op: "==" | "!=" | "<" | "<=" | ">" | ">=" | "in", value: unknown];
export type Order = [field: string, dir: "asc" | "desc"];
export type Query = {
  where?: Where[];
  order?: Order[];
  limit?: number;
  offset?: number;
  /** order 와 같은 순서의 값들. 이 값 "다음"부터 읽는다(커서) */
  startAfter?: unknown[];
};
export type Op = { op: "set"; col: string; id: string; data: Data } | { op: "delete"; col: string; id: string };
export interface Tx {
  get(col: string, id: string): Promise<Doc | undefined>;
  set(col: string, id: string, data: Data): void;
  delete(col: string, id: string): void;
}

export interface Store {
  get(col: string, id: string): Promise<Doc | undefined>;
  getMany(col: string, ids: string[]): Promise<(Doc | undefined)[]>;
  list(col: string, q?: Query): Promise<Doc[]>;
  count(col: string, where?: Where[]): Promise<number>;
  /** 문서 전체를 덮어쓴다 */
  set(col: string, id: string, data: Data): Promise<void>;
  /** 있는 문서의 일부 칸만 바꾼다. 문서가 없으면 만든다 */
  merge(col: string, id: string, patch: Data): Promise<void>;
  delete(col: string, id: string): Promise<void>;
  /** 여러 쓰기를 한 묶음으로(Firestore는 500건씩 나눠 보낸다) */
  batch(ops: Op[]): Promise<void>;
  /** 읽고 쓰는 한 단위(다른 쪽이 먼저 바꾸면 다시 시도한다). fn 안에서는 읽기를 먼저 한다 */
  tx<T>(fn: (t: Tx) => Promise<T>): Promise<T>;
}

export type MediaObject = { body: ReadableStream<Uint8Array>; size: number; contentType: string; etag: string };
export interface MediaStore {
  /** 범위를 주면 그 구간만(영상 건너뛰기용) */
  get(key: string, range?: { offset: number; length: number }): Promise<MediaObject | null>;
  head(key: string): Promise<{ size: number; contentType: string; etag: string; updated: Date } | null>;
  put(key: string, body: ArrayBuffer | Uint8Array, contentType: string): Promise<void>;
  delete(keys: string[]): Promise<void>;
  list(prefix: string): Promise<{ key: string; updated: Date }[]>;
}
