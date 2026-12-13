"use server";
import { upgradeHero } from "./legacy";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getDb, getEnv } from "../db/client";
import { auditLog } from "../db/schema";
import { hasBoard } from "../church";
import { getCurrentUser } from "../lib/auth/session";
import { describeChanges, type Change } from "./diff";
import { EDIT_COOKIE, isEditMode } from "./mode";
import { defsOfPage, getDef } from "./registry";
import { sweepOrphans } from "./sweep";
import { deletePost, savePost, sweepPostMedia, unpublishPost } from "./posts";
import { findFormByCode, listAdminForms, saveForm, sweepPostFiles } from "./forms";
import { FORM_EXTS, FORMS_BOARD, type FormExt } from "../lib/forms";
import { discardDrafts, draftsOnPage, listDrafts, listRevisions, publishDrafts, readPublished, restoreRevisionAsDraft, saveDraft, type Db, type Fail } from "./store";
import type { ContentValue, FieldDef } from "./types";

/** 로그인한 관리자만. 초기 번호 상태(번호 변경 전)는 쓸 수 없다 */
async function admin() {
  const u = await getCurrentUser();
  return u && !u.mustChangePin ? u : null;
}
const NO: Fail = { ok: false, code: "unknown_key", message: "로그인이 필요합니다." };
/** 안내 띠·화면이 방금 바뀐 초안 상태를 바로 보도록 캐시를 비운다 */
const fresh = () => revalidatePath("/", "layout");
/** 쓰지 않는 사진 정리(실패해도 저장·버리기 결과에는 영향 없음) */
const sweep = async () => { try { await sweepOrphans((await getDb()) as unknown as Db, (await getEnv()).MEDIA); } catch {} };
const db = async () => (await getDb()) as unknown as Db;
const audit = async (userId: string, action: string, target: string, detail?: unknown) =>
  (await getDb()).insert(auditLog).values({ userId, action, target, detail: detail ?? null });

export async function setEditModeAction(on: boolean): Promise<{ ok: boolean }> {
  const jar = await cookies();
  if (!on) { jar.delete(EDIT_COOKIE); fresh(); return { ok: true }; }
  if (!(await admin())) return { ok: false };
  jar.set(EDIT_COOKIE, "1", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });
  fresh();
  return { ok: true };
}

export async function saveDraftAction(key: string, value: unknown, expectedVersion: number) {
  const u = await admin();
  if (!u) return NO;
  const r = await saveDraft(await db(), String(key), value, Number(expectedVersion) || 0, u.id);
  if (r.ok) fresh();
  return r;
}

export async function publishAction(pagePath: string) {
  const u = await admin();
  if (!u) return NO;
  const r = await publishDrafts(await db(), String(pagePath), u.id);
  if (r.ok) { await audit(u.id, "content.publish", pagePath, { keys: r.keys }); await sweep(); fresh(); }
  return r;
}

export async function discardAction(pagePath: string) {
  const u = await admin();
  if (!u) return NO;
  const n = await discardDrafts(await db(), String(pagePath));
  if (n) { await audit(u.id, "content.discard", pagePath, { count: n }); await sweep(); fresh(); }
  return { ok: true as const, count: n };
}

export async function listRevisionsAction(key: string): Promise<{ id: string; createdAt: string; value: ContentValue }[]> {
  return (await admin()) ? listRevisions(await db(), String(key)) : [];
}

export async function restoreRevisionAction(key: string, revisionId: string) {
  const u = await admin();
  if (!u) return NO;
  const r = await restoreRevisionAsDraft(await db(), String(key), String(revisionId), u.id);
  if (r.ok) { await audit(u.id, "content.restore", key, { revisionId }); fresh(); }
  return r;
}

export type PanelItem = { key: string; label: string; kind: "setting" | "list"; fields: FieldDef[]; value: ContentValue; version: number; maxRows?: number; paste?: "history"; summary?: string };
export type PanelData = { editing: boolean; items: PanelItem[]; pageDrafts: number; otherDrafts: number };

/** 패널이 열릴 때·저장/실행 취소 뒤에 부르는 현재 상태. 로그인이 없으면 null */
export async function loadPanelAction(pagePath: string): Promise<PanelData | null> {
  if (!(await admin())) return null;
  const d = await db();
  const all = await listDrafts(d);
  const items: PanelItem[] = [];
  for (const def of defsOfPage(String(pagePath))) {
    const draft = all.find((x) => x.key === def.key);
    const pub = await readPublished(d, def);
    items.push({
      key: def.key, label: def.label, kind: def.storage.kind, fields: def.fields, version: draft?.version ?? 0, maxRows: def.maxRows ?? 200, paste: def.paste, summary: def.summary,
      value: upgradeStored(def.key, draft?.value ?? pub ?? def.fallback ?? (def.storage.kind === "list" ? [] : {})),
    });
  }
  const here = new Set(items.map((i) => i.key));
  const mine = all.filter((x) => here.has(x.key)).length;
  return { editing: await isEditMode(), items, pageDrafts: mine, otherDrafts: all.length - mine };
}

/** 저장 전 확인창에 보여 줄 "바뀐 항목" */
export async function changesAction(pagePath: string): Promise<Change[]> {
  if (!(await admin())) return [];
  const d = await db();
  const out: Change[] = [];
  for (const dr of await draftsOnPage(d, String(pagePath))) {
    const def = getDef(dr.key);
    if (def) out.push(...describeChanges(def, await readPublished(d, def), dr.value));
  }
  return out;
}


/** 예전에 저장된 값을 지금 편집 칸 모양으로 이어 준다 */
const upgradeStored = (key: string, v: ContentValue): ContentValue => (key === "setting:hero" && !Array.isArray(v) ? upgradeHero(v) : v);

/** 게시판 글 저장(M4-5). status: 임시저장/게시 */
export async function savePostAction(board: string, input: unknown, status: string, id?: string, expectedVersion?: number) {
  const u = await admin();
  if (!u) return { ok: false as const, message: "로그인이 필요합니다." };
  if (!hasBoard(String(board))) return { ok: false as const, message: "없는 게시판입니다." };
  const r = await savePost(await db(), String(board), input, status === "published" ? "published" : "draft", u.id, id ? String(id) : undefined, expectedVersion);
  if (r.ok) {
    await audit(u.id, id ? "post.update" : "post.create", `${board}:${r.id}`, { status: r.status });
    try { await sweepPostMedia(await db(), (await getEnv()).MEDIA); } catch {}
    fresh();
  }
  return r;
}

export async function unpublishPostAction(board: string, id: string) {
  const u = await admin();
  if (!u) return { ok: false as const, message: "로그인이 필요합니다." };
  const ok = await unpublishPost(await db(), String(board), String(id));
  if (ok) { await audit(u.id, "post.unpublish", `${board}:${id}`); fresh(); }
  return ok ? { ok: true as const } : { ok: false as const, message: "글을 찾을 수 없습니다." };
}

export async function deletePostAction(board: string, id: string) {
  const u = await admin();
  if (!u) return { ok: false as const, message: "로그인이 필요합니다." };
  const ok = await deletePost(await db(), String(board), String(id));
  if (ok) { await audit(u.id, "post.delete", `${board}:${id}`); fresh(); }
  return ok ? { ok: true as const } : { ok: false as const, message: "글을 찾을 수 없습니다." };
}

/** 노회 서식 한 건 저장(새 글 또는 수정). fileIds = 형식마다 하나씩 올려 둔 파일 */
export async function saveFormAction(input: { title: string; category: string; code: string; note?: string }, fileIds: string[], status: string, id?: string, expectedVersion?: number) {
  const u = await admin();
  if (!u) return { ok: false as const, message: "로그인이 필요합니다." };
  const r = await saveForm(await db(), { title: String(input?.title ?? ""), category: String(input?.category ?? ""), code: String(input?.code ?? ""), note: input?.note ? String(input.note) : undefined }, (Array.isArray(fileIds) ? fileIds : []).map(String), status === "published" ? "published" : "draft", u.id, id ? String(id) : undefined, expectedVersion);
  if (r.ok) {
    await audit(u.id, id ? "form.update" : "form.create", `${FORMS_BOARD}:${r.id}`, { status: r.status });
    try { await sweepPostFiles(await db(), (await getEnv()).MEDIA); } catch {}
    fresh();
  }
  return r;
}

export type BulkGroup = { category: string; code: string; title: string; fileIds: Partial<Record<FormExt, string>> };
export type BulkResult = { code: string; title: string; ok: boolean; mode: "new" | "replace"; message?: string };
/** 여러 서식 한꺼번에 등록: 같은 카테고리·번호가 이미 있으면 올린 형식의 파일만 바꾸고(제목·게시 상태는 그대로), 없으면 새로 게시한다 */
export async function bulkSaveFormsAction(groups: BulkGroup[]): Promise<{ ok: false; message: string } | { ok: true; results: BulkResult[] }> {
  const u = await admin();
  if (!u) return { ok: false, message: "로그인이 필요합니다." };
  if (!Array.isArray(groups) || groups.length === 0 || groups.length > 30) return { ok: false, message: "한 번에 30건까지 올릴 수 있습니다." };
  const d = await db();
  const results: BulkResult[] = [];
  for (const g of groups) {
    const category = String(g.category), code = String(g.code), title = String(g.title);
    const exist = await findFormByCode(d, category, code);
    const ids = Object.fromEntries(FORM_EXTS.flatMap((e) => (g.fileIds?.[e] ? [[e, String(g.fileIds[e])]] : []))) as Partial<Record<FormExt, string>>;
    if (exist) {
      const keep = exist.files.filter((f) => !ids[f.ext]).map((f) => f.id);
      const full = await import("./forms").then((m) => m.getAdminForm(d, exist.id));
      const r = await saveForm(d, { title: exist.title, category, code, note: exist.note }, [...keep, ...Object.values(ids)], exist.status === "published" ? "published" : "draft", u.id, exist.id, full?.version);
      results.push({ code, title: exist.title, ok: r.ok, mode: "replace", message: r.ok ? undefined : r.message });
    } else {
      const r = await saveForm(d, { title, category, code }, Object.values(ids), "published", u.id);
      results.push({ code, title, ok: r.ok, mode: "new", message: r.ok ? undefined : r.errors ? Object.values(r.errors).join(" ") : r.message });
    }
  }
  await audit(u.id, "form.bulk", FORMS_BOARD, { count: results.filter((r) => r.ok).length });
  try { await sweepPostFiles(d, (await getEnv()).MEDIA); } catch {}
  fresh();
  return { ok: true, results };
}

/** 일괄 등록 미리보기용: 이미 있는 서식의 번호·제목·가진 형식 */
export async function listFormCodesAction(): Promise<{ category: string; code: string; title: string; exts: FormExt[] }[]> {
  if (!(await admin())) return [];
  return (await listAdminForms(await db())).map((r) => ({ category: r.category, code: r.code, title: r.title, exts: r.files.map((f) => f.ext) }));
}
