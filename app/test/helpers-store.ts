import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { C } from "../src/db/schema";
import { MemoryMedia, MemoryStore } from "../src/server/memory-store";

export const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), "church-")));
export const memoryStore = () => new MemoryStore();
export const memoryMedia = () => new MemoryMedia();

/** 임시저장·삭제 글, 비밀 정보가 모두 있는 교회 */
export async function seedChurch(db: MemoryStore) {
  const m = (key: string, bytes: number, thumbKey: string | null, createdAt = "2026-01-01T00:00:00.000Z") =>
    db.set(C.media, key.replaceAll("/", "~"), { storageKey: key, thumbKey, mime: "image/webp", width: null, height: null, bytes, sha256: key, alt: null, refs: 1, createdAt });
  await db.set(C.users, "admin-1", { name: "관리자", pinHash: "SECRET-PINHASH", mustChangePin: true, pinFails: 0, lockedUntil: null, active: true, createdAt: "2026-01-01T00:00:00.000Z" });
  await db.set(C.sessions, "SECRET-SESSION", { userId: "admin-1", expiresAt: "2027-01-01", lastSeenAt: "2026-01-01T00:00:00.000Z", revokedAt: null });
  await db.set(C.pushSubscriptions, "s1", { endpoint: "https://SECRET-ENDPOINT", p256dh: "SECRET-P256", auth: "SECRET-AUTH", createdAt: "2026-01-01T00:00:00.000Z" });
  await db.set(C.drafts, "setting~hero", { value: "SECRET-DRAFT", version: 1, baseHash: "h", pagePath: "/", updatedBy: "admin-1", updatedAt: "2026-01-01T00:00:00.000Z" });
  await db.set(C.settings, "hero", { value: { title: "우리 '교회'", image: "/media/site/aaa.webp" }, updatedBy: null, updatedAt: "2026-01-01T00:00:00.000Z" });
  await db.set(C.lists, "staff", { items: [{ name: "홍길동", photo: "/media/site/bbb.webp" }], updatedBy: null, updatedAt: "2026-01-01T00:00:00.000Z" });
  await m("posts/one.webp", 100, "posts/t-one.webp"); await m("posts/two.webp", 200, null); await m("posts/gone.webp", 5, null); await m("posts/loose.webp", 5, null);
  const img = (key: string, thumbKey: string | null = null) => ({ key, thumbKey, alt: null, width: null, height: null });
  const post = (id: string, f: Record<string, unknown>) => db.set(C.posts, id, { summary: null, body: null, status: "published", authorId: null, publishedAt: null, deletedAt: null, version: 1, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z", images: [], photoCount: 0, cover: null, service: null, ...f });
  await post("p1", { board: "news", date: "2026-11-29", title: "소식 '하나'", body: "첫 줄\n둘째 줄", images: [img("posts/one.webp", "posts/t-one.webp")], photoCount: 1, cover: { key: "posts/one.webp", thumbKey: "posts/t-one.webp" } });
  await post("p2", { board: "gallery", date: "2025-03-02", title: "임시 글", status: "draft", images: [img("posts/two.webp")], photoCount: 1, cover: { key: "posts/two.webp", thumbKey: null } });
  await post("p3", { board: "news", date: "2024-01-01", title: "지운 글", status: "hidden", deletedAt: "2026-01-01", images: [img("posts/gone.webp")], photoCount: 1 });
}
