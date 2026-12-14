/**
 * 초안·저장·이전 버전 (docs/08 §3.1). 저장소(Store)를 인자로 받아 Firestore(운영)와 메모리(시험)에서 같은 코드가 돈다.
 * - 초안: drafts 문서 하나 = 항목 하나(목록은 목록 전체가 한 값). 방문자 화면에는 절대 쓰이지 않는다.
 * - 저장(적용): 초안 → 게시본(settings / lists)으로 옮기고, 새 값을 revisions에 남기고, 초안을 지운다. 한 번의 batch.
 * - 이전 버전: 항목마다 최근 20개. 복원은 "초안으로" 되돌려 사용자가 확인한 뒤 저장하게 한다.
 */
import { C } from "../db/schema";
import { clearCache } from "../server/cache";
import { docId, newId, stamp } from "../server/clock";
import type { Op, Store } from "../server/store";
import { hashValue } from "./hash";
import { defsOfPage, getDef } from "./registry";
import type { ContentDef, ContentValue, FieldErrors } from "./types";
import { validateContent } from "./validate";

export type Db = Store;

export const REVISION_KEEP = 20;

export type Fail = { ok: false; code: "unknown_key" | "invalid" | "conflict" | "nothing"; message: string; errors?: FieldErrors };
export type Draft = { key: string; value: ContentValue; version: number; baseHash: string; pagePath: string };

const entityOf = (d: ContentDef) => (d.storage.kind === "setting" ? ("setting" as const) : ("list_item" as const));
const entityIdOf = (d: ContentDef) => (d.storage.kind === "setting" ? d.storage.key : d.storage.listKey);

/** 지금 방문자에게 보이는(저장된) 값. 한 번도 저장된 적 없으면 undefined(목록은 빈 배열) */
export async function readPublished(db: Db, def: ContentDef): Promise<ContentValue | undefined> {
  if (def.storage.kind === "setting") return (await db.get(C.settings, docId(def.storage.key)))?.value as ContentValue | undefined;
  return ((await db.get(C.lists, docId(def.storage.listKey)))?.items ?? []) as ContentValue;
}

const toDraft = (r: { id: string; [k: string]: any }): Draft => ({ key: r.id, value: r.value as ContentValue, version: r.version, baseHash: r.baseHash, pagePath: r.pagePath });
const draftId = docId;
const fromDraftId = (id: string) => id.replaceAll("~", "/");

export async function readDraft(db: Db, key: string): Promise<Draft | undefined> {
  const r = await db.get(C.drafts, draftId(key));
  return r && { ...toDraft(r), key };
}

export async function listDrafts(db: Db, pagePath?: string): Promise<Draft[]> {
  const rows = await db.list(C.drafts, pagePath ? { where: [["pagePath", "==", pagePath]] } : {});
  return rows.map((r) => ({ ...toDraft(r), key: fromDraftId(r.id) }));
}

/** 한 화면에서 편집하는 항목들의 초안(여러 화면에 함께 보이는 항목 포함) */
export async function draftsOnPage(db: Db, pagePath: string): Promise<Draft[]> {
  const keys = new Set(defsOfPage(pagePath).map((d) => d.key));
  return (await listDrafts(db)).filter((d) => keys.has(d.key));
}

const CONFLICT: Fail = { ok: false, code: "conflict", message: "다른 창에서 먼저 수정했습니다. 화면을 새로 고쳐 주세요." };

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
  const same = (await hashValue(v.value)) === (await hashValue(published ?? (def.storage.kind === "list" ? [] : undefined)));
  const baseHash = await hashValue(published ?? null);
  const id = draftId(key);
  return db.tx(async (t) => {
    const cur = await t.get(C.drafts, id);
    if ((cur?.version ?? 0) !== expectedVersion) return CONFLICT;
    if (same) {
      if (cur) t.delete(C.drafts, id);
      return { ok: true as const, version: 0, value: v.value };
    }
    const version = cur ? expectedVersion + 1 : 1;
    t.set(C.drafts, id, { value: v.value, version, baseHash: cur?.baseHash ?? baseHash, pagePath: def.pagePath, updatedBy: userId, updatedAt: stamp() });
    return { ok: true as const, version, value: v.value };
  });
}

/** 한 화면(pagePath)의 초안을 모두 저장(적용). 하나라도 막히면 아무것도 적용하지 않는다 */
export async function publishDrafts(db: Db, pagePath: string, userId: string): Promise<{ ok: true; keys: string[] } | Fail> {
  const drafts = await draftsOnPage(db, pagePath);
  if (drafts.length === 0) return { ok: false, code: "nothing", message: "저장할 변경이 없습니다." };
  const ops: Op[] = [];
  const keys: string[] = [];
  const trims: { entity: string; entityId: string }[] = [];
  for (const d of drafts) {
    const def = getDef(d.key);
    if (!def) return { ok: false, code: "unknown_key", message: "수정할 수 없는 항목입니다." };
    const v = validateContent(def, d.value);
    if (!v.ok) return { ok: false, code: "invalid", message: `${def.label}: 입력 내용을 확인해 주세요.`, errors: v.errors };
    const published = await readPublished(db, def);
    if ((await hashValue(published ?? null)) !== d.baseHash && (await hashValue(published ?? (def.storage.kind === "list" ? [] : null))) !== d.baseHash)
      return { ok: false, code: "conflict", message: `${def.label}: 편집을 시작한 뒤 저장된 내용이 바뀌었습니다. 초안을 버리고 다시 수정해 주세요.` };

    const at = stamp();
    if (def.storage.kind === "setting") ops.push({ op: "set", col: C.settings, id: docId(def.storage.key), data: { value: v.value, updatedBy: userId, updatedAt: at } });
    else ops.push({ op: "set", col: C.lists, id: docId(def.storage.listKey), data: { items: v.value, updatedBy: userId, updatedAt: at } });
    ops.push({ op: "set", col: C.revisions, id: newId(), data: { entity: entityOf(def), entityId: entityIdOf(def), snapshot: v.value, authorId: userId, createdAt: at } });
    trims.push({ entity: entityOf(def), entityId: entityIdOf(def) });
    keys.push(d.key);
  }
  for (const k of keys) ops.push({ op: "delete", col: C.drafts, id: draftId(k) });
  await db.batch(ops);
  clearCache();
  for (const t of trims) await trimRevisions(db, t.entity, t.entityId);
  return { ok: true, keys };
}

async function trimRevisions(db: Db, entity: string, entityId: string) {
  const old = await db.list(C.revisions, { where: [["entity", "==", entity], ["entityId", "==", entityId]], order: [["createdAt", "desc"]], offset: REVISION_KEEP });
  if (old.length) await db.batch(old.map((r) => ({ op: "delete" as const, col: C.revisions, id: r.id })));
}

/** 한 화면의 초안을 모두 버린다 */
export async function discardDrafts(db: Db, pagePath: string): Promise<number> {
  const keys = (await draftsOnPage(db, pagePath)).map((d) => d.key);
  if (keys.length) await db.batch(keys.map((k) => ({ op: "delete" as const, col: C.drafts, id: draftId(k) })));
  return keys.length;
}

export type RevisionRow = { id: string; createdAt: string; value: ContentValue };

export async function listRevisions(db: Db, key: string): Promise<RevisionRow[]> {
  const def = getDef(key);
  if (!def) return [];
  const rows = await db.list(C.revisions, { where: [["entity", "==", entityOf(def)], ["entityId", "==", entityIdOf(def)]], order: [["createdAt", "desc"]], limit: REVISION_KEEP });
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
