/**
 * D1 스키마 (템플릿). 레퍼런스에서 OCR·초청메시지·드라이브·AI·승인·이메일 링크 로그인·부서/역할을 제거하고
 * 관리자 1명 구조로 단순화했다 (docs/06 §1).
 * - 시각은 UTC ISO 문자열, 날짜만 의미 있는 값(주일)은 YYYY-MM-DD 문자열.
 * - JSON 열은 text + mode:"json". 교회별 데이터는 DB를 따로 만들어 격리하므로 church_id 열이 없다.
 */
import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const now = (name: string) => text(name).notNull().default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

export const POST_STATUS = ["draft", "published", "hidden"] as const;
export type PostStatus = (typeof POST_STATUS)[number];

// ── 관리자·세션 ─────────────────────────────────────────────
/** 관리자 계정. 소규모 교회 1명 구조(역할 테이블 없음). 6자리 PIN, 초기값 000000 */
export const users = sqliteTable("users", {
  id: id(),
  name: text("name").notNull(),
  // PBKDF2 해시. 비어 있으면 초기 PIN(000000) 상태
  pinHash: text("pin_hash"),
  mustChangePin: integer("must_change_pin", { mode: "boolean" }).notNull().default(true),
  pinFails: integer("pin_fails").notNull().default(0),
  lockedUntil: text("locked_until"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: now("created_at"),
});

export const sessions = sqliteTable(
  "sessions",
  {
    // 쿠키 토큰의 SHA-256(pepper 포함) 해시
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: now("created_at"),
    lastSeenAt: now("last_seen_at"),
    expiresAt: text("expires_at").notNull(),
    userAgent: text("user_agent"),
    revokedAt: text("revoked_at"),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const auditLog = sqliteTable(
  "audit_log",
  {
    id: id(),
    userId: text("user_id"),
    action: text("action").notNull(),
    target: text("target"),
    detail: text("detail", { mode: "json" }),
    at: now("at"),
  },
  (t) => [index("audit_log_at_idx").on(t.at)],
);

/** 웹 푸시 구독(익명). endpoint는 푸시 서비스가 정한 주소라 같으면 같은 기기 */
export const pushSubscriptions = sqliteTable("push_subscriptions", {
  id: id(),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: now("created_at"),
});

/** 관리자가 보낸 알림 기록(최근 것만 화면에 표시) */
export const pushLog = sqliteTable("push_log", {
  id: id(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  url: text("url"),
  total: integer("total").notNull().default(0),
  sent: integer("sent").notNull().default(0),
  failed: integer("failed").notNull().default(0),
  removed: integer("removed").notNull().default(0),
  cursor: text("cursor"),
  done: integer("done", { mode: "boolean" }).notNull().default(false),
  createdBy: text("created_by"),
  createdAt: now("created_at"),
});

// ── 콘텐츠 (인라인 편집 기반, 편집 UI는 M4) ─────────────────
export const siteSettings = sqliteTable("site_settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
  updatedBy: text("updated_by"),
  updatedAt: now("updated_at"),
});

export const blocks = sqliteTable(
  "blocks",
  {
    id: id(),
    pageKey: text("page_key").notNull(),
    blockKey: text("block_key").notNull(),
    kind: text("kind", { enum: ["text", "rich", "image"] }).notNull(),
    published: text("published", { mode: "json" }),
    draft: text("draft", { mode: "json" }),
    updatedBy: text("updated_by"),
    updatedAt: now("updated_at"),
  },
  (t) => [uniqueIndex("blocks_page_block_uq").on(t.pageKey, t.blockKey)],
);

export const listItems = sqliteTable(
  "list_items",
  {
    id: id(),
    listKey: text("list_key").notNull(),
    parentKey: text("parent_key").notNull().default(""),
    sort: integer("sort").notNull().default(0),
    published: text("published", { mode: "json" }),
    draft: text("draft", { mode: "json" }),
    status: text("status", { enum: ["active", "deleted"] }).notNull().default("active"),
    updatedBy: text("updated_by"),
    updatedAt: now("updated_at"),
  },
  (t) => [index("list_items_key_idx").on(t.listKey, t.parentKey, t.sort)],
);

/** 인라인 편집 초안. 키 하나당 한 행, 게시하면 삭제 */
export const contentDrafts = sqliteTable("content_drafts", {
  contentKey: text("content_key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
  version: integer("version").notNull().default(1),
  baseHash: text("base_hash").notNull(),
  pagePath: text("page_path").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: now("updated_at"),
});

export const revisions = sqliteTable(
  "revisions",
  {
    id: id(),
    entity: text("entity", { enum: ["block", "list_item", "post", "setting"] }).notNull(),
    entityId: text("entity_id").notNull(),
    snapshot: text("snapshot", { mode: "json" }).notNull(),
    authorId: text("author_id"),
    createdAt: now("created_at"),
  },
  (t) => [index("revisions_entity_idx").on(t.entity, t.entityId, t.createdAt)],
);

// ── 미디어·게시글 ───────────────────────────────────────────
/** 주보는 원본 PDF를 저장하지 않고 쪽별 WebP + 썸네일만 저장(회의 B) */
export const media = sqliteTable(
  "media",
  {
    id: id(),
    storageKey: text("storage_key").notNull(),
    thumbKey: text("thumb_key"),
    mime: text("mime").notNull(),
    width: integer("width"),
    height: integer("height"),
    bytes: integer("bytes").notNull(),
    sha256: text("sha256").notNull(),
    alt: text("alt"),
    createdAt: now("created_at"),
  },
  (t) => [uniqueIndex("media_sha256_uq").on(t.sha256)],
);

/** board는 church.config.json의 boards(최대 5개) 중 하나. 앱에서 검증한다 */
export const posts = sqliteTable(
  "posts",
  {
    id: id(),
    board: text("board").notNull(),
    date: text("date").notNull(), // 주일 기준 YYYY-MM-DD
    title: text("title").notNull(),
    summary: text("summary"),
    body: text("body"),
    coverMediaId: text("cover_media_id"),
    status: text("status", { enum: POST_STATUS }).notNull().default("draft"),
    authorId: text("author_id"),
    publishedAt: text("published_at"),
    deletedAt: text("deleted_at"),
    version: integer("version").notNull().default(1),
    createdAt: now("created_at"),
    updatedAt: now("updated_at"),
  },
  (t) => [index("posts_board_date_idx").on(t.board, t.status, t.date)],
);

export const postMedia = sqliteTable(
  "post_media",
  {
    postId: text("post_id").notNull().references(() => posts.id, { onDelete: "cascade" }),
    mediaId: text("media_id").notNull().references(() => media.id),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.postId, t.mediaId] })],
);

/** 서식 게시판(forms)의 첨부 파일(hwp·pdf·hwpx). 파일 내용은 R2 `files/…`, 여기에는 이름·크기·위치만 둔다. 글에 붙기 전에는 post_id가 비어 있다 */
export const postFiles = sqliteTable(
  "post_files",
  {
    id: id(),
    postId: text("post_id").references(() => posts.id, { onDelete: "cascade" }),
    ext: text("ext").notNull(),
    name: text("name").notNull(),
    storageKey: text("storage_key").notNull(),
    bytes: integer("bytes").notNull(),
    sha256: text("sha256").notNull(),
    sort: integer("sort").notNull().default(0),
    createdAt: now("created_at"),
  },
  (t) => [index("post_files_post_idx").on(t.postId)],
);
