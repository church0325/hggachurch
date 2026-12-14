/** Firestore 구현(서버 전용, 서비스 계정 자동 인증). 에뮬레이터는 FIRESTORE_EMULATOR_HOST 가 있으면 라이브러리가 알아서 쓴다. */
import { FieldPath, Firestore, type DocumentData, type Query as FsQuery, type Transaction } from "@google-cloud/firestore";
import type { Data, Doc, Op, Query, Store, Tx, Where } from "./store";

const BATCH = 400;
const path = (f: string) => (f === "id" ? FieldPath.documentId() : f);

export class FirestoreStore implements Store {
  readonly db: Firestore;
  constructor(projectId?: string, databaseId?: string) {
    this.db = new Firestore({ projectId, databaseId, ignoreUndefinedProperties: true });
  }
  private toDoc(snap: { id: string; data(): DocumentData | undefined }): Doc | undefined {
    const d = snap.data();
    return d ? ({ ...revive(d), id: snap.id } as Doc) : undefined;
  }
  async get(col: string, id: string) { return this.toDoc(await this.db.collection(col).doc(id).get()); }
  async getMany(col: string, ids: string[]) {
    if (!ids.length) return [];
    const snaps = await this.db.getAll(...ids.map((i) => this.db.collection(col).doc(i)));
    return snaps.map((s) => this.toDoc(s));
  }
  private build(col: string, q: Query = {}): FsQuery {
    let r: FsQuery = this.db.collection(col);
    for (const [f, op, v] of q.where ?? []) r = r.where(path(f), op, v);
    for (const [f, dir] of q.order ?? []) r = r.orderBy(path(f), dir);
    if (q.startAfter) r = r.startAfter(...q.startAfter);
    if (q.offset) r = r.offset(q.offset);
    if (q.limit !== undefined) r = r.limit(q.limit);
    return r;
  }
  async list(col: string, q?: Query) { return (await this.build(col, q).get()).docs.map((d) => this.toDoc(d)!); }
  async count(col: string, where: Where[] = []) { return (await this.build(col, { where }).count().get()).data().count; }
  async set(col: string, id: string, data: Data) { await this.db.collection(col).doc(id).set(strip(data)); }
  async merge(col: string, id: string, patch: Data) { await this.db.collection(col).doc(id).set(strip(patch), { merge: true }); }
  async delete(col: string, id: string) { await this.db.collection(col).doc(id).delete(); }
  async batch(ops: Op[]) {
    for (let i = 0; i < ops.length; i += BATCH) {
      const b = this.db.batch();
      for (const o of ops.slice(i, i + BATCH)) {
        const ref = this.db.collection(o.col).doc(o.id);
        o.op === "set" ? b.set(ref, strip(o.data)) : b.delete(ref);
      }
      await b.commit();
    }
  }
  async tx<T>(fn: (t: Tx) => Promise<T>): Promise<T> {
    return this.db.runTransaction(async (t: Transaction) => {
      const tx: Tx = {
        get: async (col, id) => this.toDoc(await t.get(this.db.collection(col).doc(id))),
        set: (col, id, data) => void t.set(this.db.collection(col).doc(id), strip(data)),
        delete: (col, id) => void t.delete(this.db.collection(col).doc(id)),
      };
      return fn(tx);
    });
  }
}

const strip = (d: Data): DocumentData => { const { id: _id, ...rest } = d as Data & { id?: unknown }; return rest; };
/** Firestore 시각(Timestamp)을 Date 로 되돌린다 */
function revive(v: any): any {
  if (v && typeof v === "object") {
    if (typeof v.toDate === "function") return v.toDate();
    if (Array.isArray(v)) return v.map(revive);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, revive(x)]));
  }
  return v;
}
