/** 백업에 담을 내용 모으기(docs/13 §4.3). 문서 칸을 원시 값 그대로 담아 복원이 그대로 되돌려 넣을 수 있게 한다 */
import { C, type PostImage } from "../db/schema";
import { referencedKeys } from "../content/sweep";
import { docId } from "../server/clock";
import type { Store } from "../server/store";
import { iconKeysOf } from "./icons";

/** 백업 형식 번호. 이 값이 다른 백업은 복원하지 않는다 */
export const BACKUP_FORMAT = 2;
export const INCLUDED_COLLECTIONS = ["settings", "lists", "posts", "media"] as const;
/** PIN·로그인·알림 구독 같은 비밀 정보, 방문자에게 보인 적 없는 초안·이전 버전, 글에서 다시 만들 수 있는 집계 */
export const EXCLUDED_COLLECTIONS = ["users", "sessions", "pushSubscriptions", "pushLog", "auditLog", "drafts", "revisions", "boardMeta"] as const;

export type Row = Record<string, unknown>;
export type BackupFile = { key: string; bytes: number };
export type BackupYear = { year: string; files: BackupFile[]; bytes: number; lastChanged: string };

export async function collectBackup(db: Store, exists: (key: string) => Promise<boolean> = async () => false) {
  const settings = await db.list(C.settings);
  const lists = await db.list(C.lists);
  const posts = (await db.list(C.posts)).filter((p) => !p.deletedAt);
  const wanted = [...new Set(posts.flatMap((p) => ((p.images ?? []) as PostImage[]).map((i) => i.key)))];
  const media = (await db.getMany(C.media, wanted.map(docId))).filter((m): m is NonNullable<typeof m> => !!m);
  const tables = { settings: settings as Row[], lists: lists as Row[], posts: posts as Row[], media: media as Row[] };
  const siteKeys = [...referencedKeys([settings.map((r) => r.value), lists.map((r) => r.items)])];

  const bytesOf = new Map(media.map((m) => [m.storageKey as string, Number(m.bytes)]));
  const byYear = new Map<string, { files: Map<string, number>; lastChanged: string }>();
  for (const post of posts) {
    const imgs = (post.images ?? []) as PostImage[];
    if (!imgs.length) continue;
    const year = String(post.date).slice(0, 4);
    const y = byYear.get(year) ?? { files: new Map<string, number>(), lastChanged: "" };
    byYear.set(year, y);
    for (const i of imgs) {
      y.files.set(i.key, bytesOf.get(i.key) ?? 0);
      if (i.thumbKey) y.files.set(i.thumbKey, 0); // 작은 그림 크기는 따로 기록하지 않는다
    }
    if (String(post.updatedAt) > y.lastChanged) y.lastChanged = String(post.updatedAt);
  }
  const years: BackupYear[] = [...byYear].sort(([a], [b]) => b.localeCompare(a)).map(([year, y]) => {
    const files = [...y.files].map(([key, bytes]) => ({ key, bytes }));
    return { year, files, bytes: files.reduce((n, f) => n + f.bytes, 0), lastChanged: y.lastChanged };
  });
  const counts = { posts: posts.length, siteImages: siteKeys.length };
  // 로고에서 만든 아이콘은 문서가 가리키지 않으므로 저장소에 있는 것을 찾아 담는다(사진 수에는 세지 않는다)
  const logo = referencedKeys(settings.filter((r) => r.id === "site").map((r) => r.value));
  for (const k of [...logo].flatMap(iconKeysOf)) if (await exists(k)) siteKeys.push(k);
  return { tables, siteKeys, years, counts };
}
