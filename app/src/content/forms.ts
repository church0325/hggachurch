/**
 * 노회 서식 게시판 저장·조회. 서식 한 건 = posts(board=forms) 한 행 + post_files 최대 3행(hwp·pdf·hwpx).
 * 삭제는 글을 숨기는 것이고(deletePost), 파일 행·R2 객체는 글에 안 붙은 채 24시간이 지난 것만 sweepPostFiles 가 치운다.
 */
import { and, asc, eq, inArray, isNull, like } from "drizzle-orm";
import { postFiles, posts } from "../db/schema";
import type { Db } from "./store";
import { FORM_CATEGORIES, categoryLike, codeOrder, decodeForm, encodeForm, FORMS_BOARD, FORM_EXTS, validateForm, type FormExt, type FormInput } from "../lib/forms";

export type FormFile = { id: string; ext: FormExt; name: string; bytes: number };
export type FormRow = { id: string; title: string; date: string; category: string; code: string; note?: string; status: string; files: FormFile[] };

const live = and(eq(posts.board, FORMS_BOARD), isNull(posts.deletedAt));
const extOrder = (e: string) => FORM_EXTS.indexOf(e as FormExt);

async function filesOf(db: Db, ids: string[]): Promise<Map<string, FormFile[]>> {
  const map = new Map<string, FormFile[]>();
  if (!ids.length) return map;
  const rows: { id: string; postId: string | null; ext: string; name: string; bytes: number }[] = [];
  for (let i = 0; i < ids.length; i += 80) rows.push(...(await db.select({ id: postFiles.id, postId: postFiles.postId, ext: postFiles.ext, name: postFiles.name, bytes: postFiles.bytes }).from(postFiles).where(inArray(postFiles.postId, ids.slice(i, i + 80))).orderBy(asc(postFiles.sort))));
  for (const r of rows) {
    if (!r.postId) continue;
    const a = map.get(r.postId) ?? [];
    a.push({ id: r.id, ext: r.ext as FormExt, name: r.name, bytes: r.bytes });
    map.set(r.postId, a);
  }
  for (const a of map.values()) a.sort((x, y) => extOrder(x.ext) - extOrder(y.ext));
  return map;
}

const toRow = (p: { id: string; title: string; date: string; body: string | null; status: string }, files: Map<string, FormFile[]>): FormRow => {
  const m = decodeForm(p.body);
  return { id: p.id, title: p.title, date: p.date, category: m?.category ?? "", code: m?.code ?? "", ...(m?.note ? { note: m.note } : {}), status: p.status, files: files.get(p.id) ?? [] };
};
const byCode = (a: FormRow, b: FormRow) => codeOrder(a.code) - codeOrder(b.code) || a.title.localeCompare(b.title, "ko");

/** 방문자 목록: 게시된 서식. 카테고리·검색(제목·번호)으로 거르고 번호 순으로 쪽을 나눈다 */
export async function listForms(db: Db, o: { category?: string; q?: string; page?: number; size?: number }) {
  const size = [10, 20, 30].includes(o.size ?? 0) ? (o.size as number) : 10;
  const rows = await db.select({ id: posts.id, title: posts.title, date: posts.date, body: posts.body, status: posts.status }).from(posts)
    .where(and(live, eq(posts.status, "published"), o.category ? like(posts.body, categoryLike(o.category)) : undefined)).limit(1000);
  const needle = (o.q ?? "").toLowerCase().replace(/\s+/g, "");
  const all = rows.map((r) => toRow(r, new Map())).filter((r) => !needle || `${r.title}${r.code}`.toLowerCase().replace(/\s+/g, "").includes(needle)).sort(byCode);
  const pageCount = Math.max(1, Math.ceil(all.length / size));
  const page = Math.min(Math.max(1, o.page ?? 1), pageCount);
  const slice = all.slice((page - 1) * size, page * size);
  const files = await filesOf(db, slice.map((r) => r.id));
  return { rows: slice.map((r) => ({ ...r, files: files.get(r.id) ?? [] })), page, pageCount, total: all.length, size };
}

/** 관리자 목록: 임시저장 포함, 삭제한 서식 제외(카테고리·번호 순) */
export async function listAdminForms(db: Db): Promise<FormRow[]> {
  const rows = await db.select({ id: posts.id, title: posts.title, date: posts.date, body: posts.body, status: posts.status }).from(posts).where(live).limit(1000);
  const files = await filesOf(db, rows.map((r) => r.id));
  return rows.map((r) => toRow(r, files)).sort((a, b) => FORM_ORDER(a) - FORM_ORDER(b) || byCode(a, b));
}
const FORM_ORDER = (r: FormRow) => FORM_CATEGORIES.findIndex((c) => c.slug === r.category);

export async function getAdminForm(db: Db, id: string): Promise<(FormRow & { version: number }) | null> {
  const p = await db.select().from(posts).where(and(live, eq(posts.id, id))).get();
  if (!p) return null;
  return { ...toRow(p, await filesOf(db, [id])), version: p.version };
}

/** 같은 카테고리·번호의 (삭제되지 않은) 서식 */
export async function findFormByCode(db: Db, category: string, code: string): Promise<FormRow | null> {
  const rows = await db.select({ id: posts.id, title: posts.title, date: posts.date, body: posts.body, status: posts.status }).from(posts).where(and(live, like(posts.body, categoryLike(category)))).limit(1000);
  const hit = rows.find((r) => decodeForm(r.body)?.code === code);
  return hit ? toRow(hit, await filesOf(db, [hit.id])) : null;
}

/** 업로드한 파일 한 개를 기록한다(글에는 저장할 때 붙는다) */
export async function addFileRow(db: Db, f: { ext: FormExt; name: string; storageKey: string; bytes: number; sha256: string }): Promise<string> {
  const id = crypto.randomUUID();
  await db.insert(postFiles).values({ id, ...f });
  return id;
}

export type SaveFormResult = { ok: true; id: string; status: "draft" | "published" } | { ok: false; message: string; errors?: Record<string, string>; conflict?: true };

/**
 * 새 서식(id 없음) 또는 수정. fileIds = 이 서식에 붙일 파일 행(형식마다 하나). 기존에 붙어 있다가 빠진 파일은 떼어 둔다(24시간 뒤 정리).
 * 같은 카테고리에 같은 번호가 이미 있으면 거절한다.
 */
export async function saveForm(db: Db, raw: FormInput, fileIds: string[], status: "draft" | "published", userId: string, id?: string, expectedVersion?: number): Promise<SaveFormResult> {
  const v = validateForm(raw);
  if (!v.ok) return { ok: false, message: "입력 내용을 확인해 주세요.", errors: v.errors };
  const input = v.value;
  const dup = await findFormByCode(db, input.category, input.code);
  if (dup && dup.id !== id) return { ok: false, message: "입력 내용을 확인해 주세요.", errors: { code: `이미 있는 서식번호입니다(${dup.title}).` } };
  const files = fileIds.length ? await db.select().from(postFiles).where(inArray(postFiles.id, fileIds)) : [];
  if (files.length !== new Set(fileIds).size) return { ok: false, message: "올리지 않은 파일이 있습니다. 다시 올려 주세요." };
  if (files.some((f) => f.postId && f.postId !== id)) return { ok: false, message: "다른 서식에 붙은 파일입니다. 다시 올려 주세요." };
  if (new Set(files.map((f) => f.ext)).size !== files.length) return { ok: false, message: "같은 형식(hwp·pdf·hwpx) 파일은 하나만 붙일 수 있습니다.", errors: { files: "같은 형식 파일이 두 개 있습니다." } };
  if (files.length === 0) return { ok: false, message: "파일을 하나 이상 올려 주세요.", errors: { files: "파일을 하나 이상 올려 주세요." } };
  const stamp = new Date().toISOString();
  const body = encodeForm(input);
  const stmts: unknown[] = [];
  let postId = id;
  if (id) {
    const cur = await db.select().from(posts).where(and(live, eq(posts.id, id))).get();
    if (!cur) return { ok: false, message: "서식을 찾을 수 없습니다. 이미 삭제되었을 수 있습니다." };
    if (expectedVersion !== undefined && cur.version !== expectedVersion) return { ok: false, message: "다른 화면에서 이 서식이 바뀌었습니다. 새로고침한 뒤 다시 고쳐 주세요.", conflict: true };
    stmts.push(db.update(posts).set({ title: input.title, body, status, updatedAt: stamp, version: cur.version + 1, publishedAt: status === "published" ? cur.publishedAt ?? stamp : cur.publishedAt }).where(eq(posts.id, id)));
    stmts.push(db.update(postFiles).set({ postId: null }).where(eq(postFiles.postId, id))); // 일단 모두 떼었다가 아래에서 다시 붙인다
  } else {
    postId = crypto.randomUUID();
    stmts.push(db.insert(posts).values({ id: postId, board: FORMS_BOARD, date: stamp.slice(0, 10), title: input.title, body, status, authorId: userId, publishedAt: status === "published" ? stamp : null }));
  }
  [...files].sort((a, b) => extOrder(a.ext) - extOrder(b.ext)).forEach((f, k) => stmts.push(db.update(postFiles).set({ postId: postId!, sort: k }).where(eq(postFiles.id, f.id))));
  await db.batch(stmts);
  return { ok: true, id: postId!, status };
}

/** 올리고 서식에 안 붙은(또는 떼어 낸) 파일을 24시간 뒤 정리. 같은 내용을 다른 행이 쓰고 있으면 R2 객체는 남긴다. 지운 행 수를 돌려준다 */
export async function sweepPostFiles(db: Db, bucket: R2Bucket, now = Date.now(), minAgeMs = 24 * 60 * 60 * 1000): Promise<number> {
  const loose = await db.select().from(postFiles).where(isNull(postFiles.postId));
  const old = loose.filter((r) => now - new Date(r.createdAt).getTime() > minAgeMs);
  if (!old.length) return 0;
  const all = await db.select({ id: postFiles.id, key: postFiles.storageKey, postId: postFiles.postId }).from(postFiles);
  const usedKeys = new Set(all.filter((r) => r.postId).map((r) => r.key));
  const drop = [...new Set(old.map((r) => r.storageKey))].filter((k) => !usedKeys.has(k));
  for (let i = 0; i < drop.length; i += 100) await bucket.delete(drop.slice(i, i + 100));
  await db.delete(postFiles).where(inArray(postFiles.id, old.map((r) => r.id)));
  return old.length;
}

/** 내려받기: 게시되어 있고 삭제되지 않은 서식의 파일만 */
export async function getPublicFile(db: Db, fileId: string) {
  return db.select({ id: postFiles.id, ext: postFiles.ext, name: postFiles.name, key: postFiles.storageKey, bytes: postFiles.bytes }).from(postFiles)
    .innerJoin(posts, eq(posts.id, postFiles.postId)).where(and(eq(postFiles.id, fileId), eq(posts.board, FORMS_BOARD), eq(posts.status, "published"), isNull(posts.deletedAt))).get();
}
