import { isEditMode } from "../content/mode";
import { readDraft } from "../content/store";
import { cached } from "../server/cache";
import { docId } from "../server/clock";
import { getDb } from "./client";
import { C } from "./schema";

/** 편집 보기일 때만 초안(저장 전 값)을 돌려준다. 방문자에게는 항상 undefined */
async function draftOf<T>(key: string): Promise<T | undefined> {
  if (!(await isEditMode())) return undefined;
  return (await readDraft(await getDb(), key))?.value as T | undefined;
}

/** 설정 한 키. 없으면 undefined. 편집 보기에서는 초안이 있으면 초안 */
export async function getSetting<T>(key: string): Promise<T | undefined> {
  const draft = await draftOf<T>(`setting:${key}`);
  if (draft !== undefined) return draft;
  return cached(`s:${key}`, async () => (await (await getDb()).get(C.settings, docId(key)))?.value as T | undefined);
}

/** 목록 한 개(항목 순서대로). 편집 보기에서는 초안이 있으면 초안 */
export async function getList<T>(listKey: string): Promise<T[]> {
  const draft = await draftOf<T[]>(`list:${listKey}`);
  if (draft !== undefined) return draft;
  return cached(`l:${listKey}`, async () => (((await (await getDb()).get(C.lists, docId(listKey)))?.items ?? []) as T[]));
}
