/**
 * 올리고 쓰지 않은 사진 정리. 어디서도 가리키지 않고(저장본·초안·이전 버전) 24시간이 지난 `site/` 파일만 지운다.
 * 이전 버전이 가리키는 사진은 남겨 둔다(이전 버전 복원이 깨지지 않게).
 */
import { C } from "../db/schema";
import type { MediaStore } from "../server/store";
import type { Db } from "./store";
import { iconKeysOf } from "../lib/icons";

export const SWEEP_MIN_AGE_MS = 24 * 60 * 60 * 1000;
const REF = /\/media\/(site\/[A-Za-z0-9._-]{1,200})/g;

/** 값(JSON)들 안에서 가리키는 `site/…` 키를 모은다 */
export function referencedKeys(values: unknown[]): Set<string> {
  const out = new Set<string>();
  for (const v of values) for (const m of JSON.stringify(v ?? null).matchAll(REF)) out.add(m[1]);
  return out;
}

export async function sweepOrphans(db: Db, bucket: MediaStore, now = Date.now()): Promise<number> {
  const values: unknown[] = [];
  for (const r of await db.list(C.settings)) values.push(r.value);
  for (const r of await db.list(C.lists)) values.push(r.items);
  for (const r of await db.list(C.drafts)) values.push(r.value);
  for (const r of await db.list(C.revisions)) values.push(r.snapshot);
  const used = referencedKeys(values);
  for (const k of [...used]) for (const icon of iconKeysOf(k)) used.add(icon); // 로고의 아이콘은 이름으로만 이어진다
  const doomed: string[] = [];
  for (const o of await bucket.list("site/")) if (!used.has(o.key) && now - o.updated.getTime() > SWEEP_MIN_AGE_MS) doomed.push(o.key);
  if (doomed.length) await bucket.delete(doomed);
  return doomed.length;
}
