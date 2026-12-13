import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

/** 모든 마이그레이션을 적용한 메모리 DB */
export function memoryDb() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".sql")).sort()) db.exec(readFileSync(new URL(f, dir), "utf8").replaceAll("--> statement-breakpoint", ""));
  const query = async (q: string) => db.prepare(q).all().map((r) => ({ ...r })) as Record<string, unknown>[];
  return { db, query };
}

/** 임시저장·삭제 글, 비밀 정보가 모두 있는 교회 */
export function seedChurch(db: DatabaseSync) {
  db.exec(`
    INSERT INTO users (id, name, pin_hash) VALUES ('admin-1', '관리자', 'SECRET-PINHASH');
    INSERT INTO sessions (id, user_id, expires_at) VALUES ('SECRET-SESSION', 'admin-1', '2027-01-01');
    INSERT INTO push_subscriptions (id, endpoint, p256dh, auth) VALUES ('s1', 'https://SECRET-ENDPOINT', 'SECRET-P256', 'SECRET-AUTH');
    INSERT INTO content_drafts (content_key, value, base_hash, page_path, updated_by) VALUES ('setting:hero', '"SECRET-DRAFT"', 'h', '/', 'admin-1');
    INSERT INTO site_settings (key, value) VALUES ('hero', '{"title":"우리 ''교회''","image":"/media/site/aaa.webp"}');
    INSERT INTO list_items (id, list_key, sort, published) VALUES ('l1', 'staff', 0, '{"name":"홍길동","photo":"/media/site/bbb.webp"}');
    INSERT INTO list_items (id, list_key, sort, published, status) VALUES ('l2', 'staff', 1, '{"name":"삭제됨"}', 'deleted');
    INSERT INTO media (id, storage_key, thumb_key, mime, bytes, sha256) VALUES ('m1', 'posts/one.webp', 'posts/t-one.webp', 'image/webp', 100, 'a'), ('m2', 'posts/two.webp', NULL, 'image/webp', 200, 'b'), ('m3', 'posts/gone.webp', NULL, 'image/webp', 5, 'c'), ('m4', 'posts/loose.webp', NULL, 'image/webp', 5, 'd');
    INSERT INTO posts (id, board, date, title, body, status, cover_media_id) VALUES ('p1', 'news', '2026-11-29', '소식 ''하나''', '첫 줄
둘째 줄', 'published', 'm1'), ('p2', 'gallery', '2025-03-02', '임시 글', NULL, 'draft', 'm2');
    INSERT INTO posts (id, board, date, title, status, deleted_at) VALUES ('p3', 'news', '2024-01-01', '지운 글', 'hidden', '2026-01-01');
    INSERT INTO post_media (post_id, media_id, sort) VALUES ('p1', 'm1', 0), ('p2', 'm2', 0), ('p3', 'm3', 0);
  `);
}
