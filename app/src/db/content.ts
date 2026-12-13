import { and, asc, eq } from "drizzle-orm";
import { isEditMode } from "../content/mode";
import { readDraft, type Db } from "../content/store";
import { getDb } from "./client";
import { listItems, siteSettings } from "./schema";

/** 편집 보기일 때만 초안(저장 전 값)을 돌려준다. 방문자에게는 항상 undefined */
async function draftOf<T>(key: string): Promise<T | undefined> {
  if (!(await isEditMode())) return undefined;
  return (await readDraft((await getDb()) as unknown as Db, key))?.value as T | undefined;
}

/** site_settings 한 키. 없으면 undefined. 편집 보기에서는 초안이 있으면 초안 */
export async function getSetting<T>(key: string): Promise<T | undefined> {
  const draft = await draftOf<T>(`setting:${key}`);
  if (draft !== undefined) return draft;
  const db = await getDb();
  return (await db.select().from(siteSettings).where(eq(siteSettings.key, key)).get())?.value as T | undefined;
}

/** list_items 한 목록(활성 항목만, sort 순). 편집 보기에서는 초안이 있으면 초안 */
export async function getList<T>(listKey: string): Promise<T[]> {
  const draft = await draftOf<T[]>(`list:${listKey}`);
  if (draft !== undefined) return draft;
  const db = await getDb();
  const rows = await db.select().from(listItems).where(and(eq(listItems.listKey, listKey), eq(listItems.status, "active"))).orderBy(asc(listItems.sort));
  return rows.map((r) => r.published as T);
}
