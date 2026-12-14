"use server";
import { upgradeHero } from "./legacy";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getDb, getMedia } from "../db/client";
import { audit as writeAudit } from "../server/audit";
import { hasBoard } from "../church";
import { getCurrentUser } from "../lib/auth/session";
import { describeChanges, type Change } from "./diff";
import { EDIT_COOKIE, isEditMode } from "./mode";
import { defsOfPage, getDef } from "./registry";
import { sweepOrphans } from "./sweep";
import { deletePost, savePost, sweepPostMedia, unpublishPost } from "./posts";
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
const sweep = async () => { try { await sweepOrphans(await getDb(), await getMedia()); } catch {} };
const db = async () => getDb();
const audit = async (userId: string, action: string, target: string, detail?: unknown) => writeAudit(await getDb(), userId, action, target, detail);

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
    try { await sweepPostMedia(await db(), await getMedia()); } catch {}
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
