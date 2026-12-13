/** 백업에 담을 내용 모으기(docs/13 §4.3). DB 열 이름·원시 값 그대로 담아 복원이 그대로 넣을 수 있게 한다 */
import { referencedKeys } from "../content/sweep";
import { iconKeysOf } from "./icons";

export const INCLUDED_TABLES = ["site_settings", "list_items", "blocks", "posts", "post_media", "media", "post_files"];
/** PIN·로그인·알림 구독 같은 비밀 정보와, 방문자에게 보인 적 없는 초안·이전 버전 */
export const EXCLUDED_TABLES = ["users", "sessions", "push_subscriptions", "push_log", "audit_log", "content_drafts", "revisions"];

export type Row = Record<string, unknown>;
export type Query = (sql: string) => Promise<Row[]>;
export type BackupFile = { key: string; bytes: number };
export type BackupYear = { year: string; files: BackupFile[]; bytes: number; lastChanged: string };

const LIVE_POSTS = "SELECT id FROM posts WHERE deleted_at IS NULL";
const USED_MEDIA = `SELECT media_id FROM post_media WHERE post_id IN (${LIVE_POSTS}) UNION SELECT cover_media_id FROM posts WHERE deleted_at IS NULL AND cover_media_id IS NOT NULL`;

export async function collectBackup(query: Query, exists: (key: string) => Promise<boolean> = async () => false) {
  const tables: Record<string, Row[]> = {
    site_settings: await query("SELECT * FROM site_settings"),
    list_items: await query("SELECT * FROM list_items WHERE status != 'deleted'"),
    blocks: await query("SELECT * FROM blocks"),
    posts: await query("SELECT * FROM posts WHERE deleted_at IS NULL"),
    post_media: await query(`SELECT * FROM post_media WHERE post_id IN (${LIVE_POSTS})`),
    media: await query(`SELECT * FROM media WHERE id IN (${USED_MEDIA})`),
    post_files: await query(`SELECT * FROM post_files WHERE post_id IN (${LIVE_POSTS})`),
  };
  const siteKeys = [...referencedKeys([tables.site_settings, tables.list_items, tables.blocks])];

  const media = new Map(tables.media.map((m) => [m.id, m]));
  const posts = new Map(tables.posts.map((p) => [p.id, p]));
  const byYear = new Map<string, { files: Map<string, number>; lastChanged: string }>();
  for (const link of tables.post_media) {
    const post = posts.get(link.post_id), m = media.get(link.media_id);
    if (!post || !m) continue;
    const year = String(post.date).slice(0, 4);
    const y = byYear.get(year) ?? { files: new Map<string, number>(), lastChanged: "" };
    byYear.set(year, y);
    y.files.set(String(m.storage_key), Number(m.bytes));
    if (m.thumb_key) y.files.set(String(m.thumb_key), 0); // 작은 그림 크기는 DB에 없다
    if (String(post.updated_at) > y.lastChanged) y.lastChanged = String(post.updated_at);
  }
  const years: BackupYear[] = [...byYear].sort(([a], [b]) => b.localeCompare(a)).map(([year, y]) => {
    const files = [...y.files].map(([key, bytes]) => ({ key, bytes }));
    return { year, files, bytes: files.reduce((n, f) => n + f.bytes, 0), lastChanged: y.lastChanged };
  });
  const counts = { posts: tables.posts.length, siteImages: siteKeys.length };
  // 로고에서 만든 아이콘은 DB가 가리키지 않으므로 저장소에 있는 것을 찾아 담는다(사진 수에는 세지 않는다)
  const logo = referencedKeys(tables.site_settings.filter((r) => r.key === "site"));
  for (const k of [...logo].flatMap(iconKeysOf)) if (await exists(k)) siteKeys.push(k);
  // 노회 서식 파일(hwp·pdf·hwpx): 연도와 무관한 한 묶음으로 기본 자료에 함께 담는다(합쳐도 수십 MB)
  const docKeys = [...new Set(tables.post_files.map((f) => String(f.storage_key)))];
  return { tables, siteKeys, docKeys, years, counts };
}
