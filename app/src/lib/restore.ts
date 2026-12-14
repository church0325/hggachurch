/** 백업(format 2)의 문서를 저장소에 되돌려 넣는다. PIN·알림 구독 같은 비밀 정보는 건드리지 않는다 */
import { rebuildBoardMeta } from "../content/posts";
import { C } from "../db/schema";
import type { Op, Store } from "../server/store";
import { BACKUP_FORMAT, INCLUDED_COLLECTIONS, type Row } from "./backup";

export type Tables = Partial<Record<(typeof INCLUDED_COLLECTIONS)[number], Row[]>>;

export async function restoreTables(db: Store, tables: Tables, { replace }: { replace: boolean }) {
  const unknown = Object.keys(tables).filter((t) => !(INCLUDED_COLLECTIONS as readonly string[]).includes(t));
  if (unknown.length) throw new Error(`복원 대상이 아닌 항목: ${unknown.join(", ")}`);
  if (replace) for (const c of INCLUDED_COLLECTIONS) { const old = await db.list(c); if (old.length) await db.batch(old.map((d) => ({ op: "delete" as const, col: c, id: d.id }))); }
  const ops: Op[] = [];
  for (const c of INCLUDED_COLLECTIONS) for (const row of tables[c] ?? []) {
    const { id, ...data } = row as Row & { id: string };
    if (typeof id !== "string" || !id || id.includes("/")) throw new Error(`잘못된 문서 id: ${c}`);
    ops.push({ op: "set", col: c, id, data });
  }
  await db.batch(ops);
  for (const b of new Set((tables.posts ?? []).map((p) => String(p.board)))) await rebuildBoardMeta(db, b);
  return { posts: tables.posts?.length ?? 0 };
}

export { BACKUP_FORMAT };
