/** 시험·로컬용 메모리 구현. 질의 규칙은 Firestore와 같게 맞춘다(문서 칸이 없으면 그 조건에 걸리지 않음). */
import { createHash } from "node:crypto";
import type { Data, Doc, MediaObject, MediaStore, Op, Query, Store, Tx, Where } from "./store";

const clone = <T>(v: T): T => structuredClone(v);
const val = (d: Doc, f: string) => (f === "id" ? d.id : d[f]);
const cmp = (a: unknown, b: unknown) => {
  const x = a instanceof Date ? a.getTime() : a, y = b instanceof Date ? b.getTime() : b;
  return (x as any) < (y as any) ? -1 : (x as any) > (y as any) ? 1 : 0;
};
const keep = (d: Doc, [f, op, v]: Where) => {
  const x = val(d, f);
  if (x === undefined) return false;
  switch (op) {
    case "==": return cmp(x, v) === 0;
    case "!=": return cmp(x, v) !== 0;
    case "<": return cmp(x, v) < 0;
    case "<=": return cmp(x, v) <= 0;
    case ">": return cmp(x, v) > 0;
    case ">=": return cmp(x, v) >= 0;
    case "in": return (v as unknown[]).some((y) => cmp(x, y) === 0);
  }
};

export class MemoryStore implements Store {
  cols = new Map<string, Map<string, Data>>();
  private col(c: string) { let m = this.cols.get(c); if (!m) this.cols.set(c, (m = new Map())); return m; }
  private doc(c: string, id: string): Doc | undefined { const d = this.cols.get(c)?.get(id); return d ? ({ ...clone(d), id } as Doc) : undefined; }
  async get(c: string, id: string) { return this.doc(c, id); }
  async getMany(c: string, ids: string[]) { return ids.map((i) => this.doc(c, i)); }
  async list(c: string, q: Query = {}) {
    let rows = [...(this.cols.get(c)?.keys() ?? [])].map((id) => this.doc(c, id)!);
    for (const w of q.where ?? []) rows = rows.filter((d) => keep(d, w));
    const order = q.order ?? [["id", "asc"]];
    // 정렬 기준 칸이 없는 문서는 Firestore처럼 결과에서 빠진다
    if (q.order) rows = rows.filter((d) => order.every(([f]) => val(d, f) !== undefined));
    rows.sort((a, b) => { for (const [f, dir] of order) { const r = cmp(val(a, f), val(b, f)); if (r) return dir === "desc" ? -r : r; } return 0; });
    if (q.startAfter) {
      const after = q.startAfter;
      rows = rows.filter((d) => { for (const [i, [f, dir]] of order.entries()) { const r = cmp(val(d, f), after[i]); if (r) return dir === "desc" ? r < 0 : r > 0; } return false; });
    }
    return rows.slice(q.offset ?? 0, q.limit === undefined ? undefined : (q.offset ?? 0) + q.limit);
  }
  async count(c: string, where: Where[] = []) { return (await this.list(c, { where })).length; }
  async set(c: string, id: string, data: Data) { const { id: _drop, ...rest } = data as Data & { id?: unknown }; this.col(c).set(id, clone(rest)); }
  async merge(c: string, id: string, patch: Data) { const cur = this.cols.get(c)?.get(id) ?? {}; this.col(c).set(id, { ...cur, ...clone(patch) }); }
  async delete(c: string, id: string) { this.cols.get(c)?.delete(id); }
  async batch(ops: Op[]) { for (const o of ops) o.op === "set" ? await this.set(o.col, o.id, o.data) : await this.delete(o.col, o.id); }
  private queue: Promise<unknown> = Promise.resolve();
  /** 한 번에 하나씩 실행해 Firestore 트랜잭션(충돌하면 다시 시도)과 같은 결과를 낸다 */
  tx<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
    const run = this.queue.then(() => this.runTx(fn));
    this.queue = run.catch(() => undefined);
    return run;
  }
  private async runTx<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
    const writes: Op[] = [];
    const t: Tx = {
      get: (c, id) => this.get(c, id),
      set: (col, id, data) => void writes.push({ op: "set", col, id, data }),
      delete: (col, id) => void writes.push({ op: "delete", col, id }),
    };
    const r = await fn(t);
    await this.batch(writes);
    return r;
  }
}

export class MemoryMedia implements MediaStore {
  objects = new Map<string, { bytes: Uint8Array; contentType: string; updated: Date }>();
  private etag = (b: Uint8Array) => `"${createHash("md5").update(b).digest("hex")}"`;
  async get(key: string, range?: { offset: number; length: number }): Promise<MediaObject | null> {
    const o = this.objects.get(key);
    if (!o) return null;
    const part = range ? o.bytes.subarray(range.offset, range.offset + range.length) : o.bytes;
    return { body: new Response(part as BodyInit).body!, size: o.bytes.length, contentType: o.contentType, etag: this.etag(o.bytes) };
  }
  async head(key: string) { const o = this.objects.get(key); return o ? { size: o.bytes.length, contentType: o.contentType, etag: this.etag(o.bytes), updated: o.updated } : null; }
  async put(key: string, body: ArrayBuffer | Uint8Array, contentType: string) { this.objects.set(key, { bytes: new Uint8Array(body instanceof Uint8Array ? body : new Uint8Array(body)).slice(), contentType, updated: new Date() }); }
  async delete(keys: string[]) { for (const k of keys) this.objects.delete(k); }
  async list(prefix: string) { return [...this.objects].filter(([k]) => k.startsWith(prefix)).map(([key, o]) => ({ key, updated: o.updated })); }
}
