/**
 * 초안·저장·이전 버전 (docs/08 §3.1). db를 인자로 받아 D1(운영)과 메모리 SQLite(시험) 모두에서 같은 코드가 돈다.
 * - 초안: content_drafts 한 행 = 항목 하나(목록은 목록 전체가 한 값). 방문자 화면에는 절대 쓰이지 않는다.
 * - 저장(적용): 초안 → 게시본(site_settings / list_items)으로 옮기고, 새 값을 revisions에 남기고, 초안을 지운다. 한 번의 batch.
 * - 이전 버전: 항목마다 최근 20개. 복원은 "초안으로" 되돌려 사용자가 확인한 뒤 저장하게 한다.
 */
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import * as schema from "../db/schema";
import { contentDrafts, listItems, revisions, siteSettings } from "../db/schema";
import { hashValue } from "./hash";
import { defsOfPage, getDef } from "./registry";
import type { ContentDef, ContentValue, FieldErrors } from "./types";
import { validateContent } from "./validate";

export type Db = BaseSQLiteDatabase<"async", any, typeof schema> & { batch: (q: any[]) => Promise<any> };

export const REVISION_KEEP = 20;

export type Fail = { ok: false; code: "unknown_key" | "invalid" | "conflict" | "nothing"; message: string; errors?: FieldErrors };
export type Draft = { key: string; value: ContentValue; version: number; baseHash: string; pagePath: string };

const entityOf = (d: ContentDef) => (d.storage.kind === "setting" ? ("setting" as const) : ("list_item" as const));
const entityIdOf = (d: ContentDef) => (d.storage.kind === "setting" ? d.storage.key : d.storage.listKey);

/** 지금 방문자에게 보이는(저장된) 값. 한 번도 저장된 적 없으면 undefined(목록은 빈 배열) */
export async function readPublished(db: Db, def: ContentDef): Promise<ContentValue | undefined> {
  if (def.storage.kind === "setting") {
    return (await db.select().from(siteSettings).where(eq(siteSettings.key, def.storage.key)).get())?.value as ContentValue | undefined;
  }
  const rows = await db.select().from(listItems).where(and(eq(listItems.listKey, def.storage.listKey), eq(listItems.status, "active"))).orderBy(asc(listItems.sort));
  return rows.map((r) => r.published as Record<string, unknown>);
}

export async function readDraft(db: Db, key: string): Promise<Draft | undefined> {
  const r = await db.select().from(contentDrafts).where(eq(contentDrafts.contentKey, key)).get();
  return r && { key: r.contentKey, value: r.value as ContentValue, version: r.version, baseHash: r.baseHash, pagePath: r.pagePath };
}

export async function listDrafts(db: Db, pagePath?: string): Promise<Draft[]> {
  const rows = pagePath ? await db.select().from(contentDrafts).where(eq(contentDrafts.pagePath, pagePath)) : await db.select().from(contentDrafts);
  return rows.map((r) => ({ key: r.contentKey, value: r.value as ContentValue, version: r.version, baseHash: r.baseHash, pagePath: r.pagePath }));
}

/** 한 화면에서 편집하는 항목들의 초안(여러 화면에 함께 보이는 항목 포함) */
export async function draftsOnPage(db: Db, pagePath: string): Promise<Draft[]> {
  const keys = new Set(defsOfPage(pagePath).map((d) => d.key));
  return (await listDrafts(db)).filter((d) => keys.has(d.key));
}

/**
 * 초안 저장. expectedVersion = 패널이 마지막으로 받은 초안 버전(처음이면 0).
 * 다른 창에서 먼저 바꿨으면 conflict. 저장본과 같아지면 초안을 지운다(version 0).
 */
export async function saveDraft(db: Db, key: string, raw: unknown, expectedVersion: number, userId: string): Promise<{ ok: true; version: number; value: ContentValue } | Fail> {
  const def = getDef(key);
  if (!def) return { ok: false, code: "unknown_key", message: "수정할 수 없는 항목입니다." };
  const v = validateContent(def, raw);
  if (!v.ok) return { ok: false, code: "invalid", message: "입력 내용을 확인해 주세요.", errors: v.errors };

  const published = await readPublished(db, def);
  const cur = await readDraft(db, key);
  if ((cur?.version ?? 0) !== expectedVersion) return { ok: false, code: "conflict", message: "다른 창에서 먼저 수정했습니다. 화면을 새로 고쳐 주세요." };

  if ((await hashValue(v.value)) === (await hashValue(published ?? (def.storage.kind === "list" ? [] : undefined)))) {
    if (cur) await db.delete(contentDrafts).where(eq(contentDrafts.contentKey, key));
    return { ok: true, version: 0, value: v.value };
  }
  if (!cur) {
    await db.insert(contentDrafts).values({ contentKey: key, value: v.value, version: 1, baseHash: await hashValue(published ?? null), pagePath: def.pagePath, updatedBy: userId });
    return { ok: true, version: 1, value: v.value };
  }
  await db.update(contentDrafts).set({ value: v.value, version: expectedVersion + 1, updatedBy: userId, updatedAt: new Date().toISOString() }).where(and(eq(contentDrafts.contentKey, key), eq(contentDrafts.version, expectedVersion)));
  const after = await readDraft(db, key);
  if (after?.version !== expectedVersion + 1) return { ok: false, code: "conflict", message: "다른 창에서 먼저 수정했습니다. 화면을 새로 고쳐 주세요." };
  return { ok: true, version: after.version, value: v.value };
}

/** 한 화면(pagePath)의 초안을 모두 저장(적용). 하나라도 막히면 아무것도 적용하지 않는다 */
export async function publishDrafts(db: Db, pagePath: string, userId: string): Promise<{ ok: true; keys: string[] } | Fail> {
  const drafts = await draftsOnPage(db, pagePath);
  if (drafts.length === 0) return { ok: false, code: "nothing", message: "저장할 변경이 없습니다." };
  const stmts: any[] = [];
  const keys: string[] = [];
  for (const d of drafts) {
    const def = getDef(d.key);
    if (!def) return { ok: false, code: "unknown_key", message: "수정할 수 없는 항목입니다." };
    const v = validateContent(def, d.value);
    if (!v.ok) return { ok: false, code: "invalid", message: `${def.label}: 입력 내용을 확인해 주세요.`, errors: v.errors };
    const published = await readPublished(db, def);
    if ((await hashValue(published ?? null)) !== d.baseHash && (await hashValue(published ?? (def.storage.kind === "list" ? [] : null))) !== d.baseHash)
      return { ok: false, code: "conflict", message: `${def.label}: 편집을 시작한 뒤 저장된 내용이 바뀌었습니다. 초안을 버리고 다시 수정해 주세요.` };

    if (def.storage.kind === "setting") {
      const key = def.storage.key;
      stmts.push(
        db.insert(siteSettings).values({ key, value: v.value, updatedBy: userId }).onConflictDoUpdate({ target: siteSettings.key, set: { value: v.value, updatedBy: userId, updatedAt: new Date().toISOString() } }),
      );
    } else {
      const listKey = def.storage.listKey;
      stmts.push(db.delete(listItems).where(eq(listItems.listKey, listKey)));
      (v.value as Record<string, unknown>[]).forEach((row, i) =>
        stmts.push(db.insert(listItems).values({ id: crypto.randomUUID(), listKey, parentKey: "", sort: i, published: row, status: "active", updatedBy: userId })),
      );
    }
    stmts.push(db.insert(revisions).values({ entity: entityOf(def), entityId: entityIdOf(def), snapshot: v.value, authorId: userId }));
    stmts.push(
      db.delete(revisions).where(
        and(
          eq(revisions.entity, entityOf(def)),
          eq(revisions.entityId, entityIdOf(def)),
          sql`${revisions.id} NOT IN (SELECT id FROM revisions WHERE entity = ${entityOf(def)} AND entity_id = ${entityIdOf(def)} ORDER BY created_at DESC, rowid DESC LIMIT ${REVISION_KEEP})`,
        ),
      ),
    );
    keys.push(d.key);
  }
  stmts.push(db.delete(contentDrafts).where(inArray(contentDrafts.contentKey, keys)));
  await db.batch(stmts);
  return { ok: true, keys };
}

/** 한 화면의 초안을 모두 버린다 */
export async function discardDrafts(db: Db, pagePath: string): Promise<number> {
  const keys = (await draftsOnPage(db, pagePath)).map((d) => d.key);
  const n = keys.length;
  if (n) await db.delete(contentDrafts).where(inArray(contentDrafts.contentKey, keys));
  return n;
}

export type RevisionRow = { id: string; createdAt: string; value: ContentValue };

export async function listRevisions(db: Db, key: string): Promise<RevisionRow[]> {
  const def = getDef(key);
  if (!def) return [];
  const rows = await db.select().from(revisions).where(and(eq(revisions.entity, entityOf(def)), eq(revisions.entityId, entityIdOf(def)))).orderBy(desc(revisions.createdAt), sql`rowid DESC`).limit(REVISION_KEEP);
  return rows.map((r) => ({ id: r.id, createdAt: r.createdAt, value: r.snapshot as ContentValue }));
}

/** 이전 버전을 "초안으로" 불러온다. 사용자가 화면에서 확인한 뒤 저장해야 적용된다 */
export async function restoreRevisionAsDraft(db: Db, key: string, revisionId: string, userId: string) {
  const def = getDef(key);
  if (!def) return { ok: false, code: "unknown_key", message: "수정할 수 없는 항목입니다." } as Fail;
  const rev = (await listRevisions(db, key)).find((r) => r.id === revisionId);
  if (!rev) return { ok: false, code: "nothing", message: "이전 버전을 찾을 수 없습니다." } as Fail;
  const cur = await readDraft(db, key);
  return saveDraft(db, key, rev.value, cur?.version ?? 0, userId);
}

export { defsOfPage };
