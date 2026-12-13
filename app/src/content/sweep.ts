/**
 * 올리고 쓰지 않은 사진 정리. 어디서도 가리키지 않고(저장본·초안·이전 버전) 24시간이 지난 `site/` 파일만 지운다.
 * 이전 버전이 가리키는 사진은 남겨 둔다(이전 버전 복원이 깨지지 않게).
 */
import { listItems, siteSettings, contentDrafts, revisions } from "../db/schema";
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

export async function sweepOrphans(db: Db, bucket: R2Bucket, now = Date.now()): Promise<number> {
  const values: unknown[] = [];
  for (const r of await db.select({ v: siteSettings.value }).from(siteSettings)) values.push(r.v);
  for (const r of await db.select({ v: listItems.published }).from(listItems)) values.push(r.v);
  for (const r of await db.select({ v: contentDrafts.value }).from(contentDrafts)) values.push(r.v);
  for (const r of await db.select({ v: revisions.snapshot }).from(revisions)) values.push(r.v);
  const used = referencedKeys(values);
  for (const k of [...used]) for (const icon of iconKeysOf(k)) used.add(icon); // 로고의 아이콘은 이름으로만 이어진다
  const doomed: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: "site/", cursor });
    for (const o of page.objects) if (!used.has(o.key) && now - o.uploaded.getTime() > SWEEP_MIN_AGE_MS) doomed.push(o.key);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  for (let i = 0; i < doomed.length; i += 100) await bucket.delete(doomed.slice(i, i + 100));
  return doomed.length;
}
