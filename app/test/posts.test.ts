import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "../src/db/schema";
import { deletePost, getAdminPost, listAdminPosts, savePost, sweepPostMedia, validatePost } from "../src/content/posts";
import type { Db } from "../src/content/store";

function testDb() {
  const s = new DatabaseSync(":memory:");
  s.exec(readFileSync(new URL("../migrations/0000_init.sql", import.meta.url), "utf8").replaceAll("--> statement-breakpoint", ""));
  const run = (q: string, p: unknown[], method: string) => {
    const st = s.prepare(q);
    if (method === "run") { st.run(...(p as any[])); return { rows: [] as any[] }; }
    st.setReturnArrays(true);
    const rows = st.all(...(p as any[])) as any[];
    return { rows: (method === "get" ? rows[0] : rows) as any };
  };
  return drizzle(async (q, p, m) => run(q, p, m), async (qs) => {
    s.exec("BEGIN");
    try { const out = qs.map((x) => run(x.sql, x.params, x.method)); s.exec("COMMIT"); return out; } catch (e) { s.exec("ROLLBACK"); throw e; }
  }, { schema }) as unknown as Db;
}

const addMedia = async (db: Db, name: string, at = new Date().toISOString()) =>
  db.insert(schema.media).values({ storageKey: `posts/${name}.webp`, mime: "image/webp", bytes: 10, sha256: name, createdAt: at });

test("글 검증: 필수·날짜·사진 설명(주보 제외)·중복 사진", () => {
  assert.ok(validatePost("news", { title: "제목", date: "2026-12-06" }).ok);
  const bad = validatePost("news", { title: "", date: "2026-02-30" });
  assert.ok(!bad.ok && bad.errors?.title);
  assert.ok(!validatePost("news", { title: "t", date: "2026-02-30" }).ok, "없는 날짜");
  const noAlt = validatePost("gallery", { title: "t", date: "2026-12-06", images: [{ path: "/media/posts/a.webp", alt: "" }] });
  assert.ok(!noAlt.ok && noAlt.errors?.["images.0.alt"]);
  assert.ok(validatePost("bulletin", { title: "t", date: "2026-12-06", images: [{ path: "/media/posts/a.webp" }] }).ok, "주보는 설명 없어도 됨");
  const dup = validatePost("gallery", { title: "t", date: "2026-12-06", images: [{ path: "/media/posts/a.webp", alt: "가" }, { path: "/media/posts/a.webp", alt: "나" }] });
  assert.ok(!dup.ok && dup.errors?.images);
  for (const path of ["/media/site/a.webp", "https://evil/x.png", "/media/posts/../x"]) {
    assert.ok(!validatePost("gallery", { title: "t", date: "2026-12-06", images: [{ path, alt: "x" }] }).ok, path);
  }
  const link = validatePost("news", { title: "t", date: "2026-12-06", body: "[x](javascript:1)" });
  assert.ok(!link.ok);
});

test("글 저장: 새 글 → 수정 → 임시저장/게시 → 삭제, 사진 순서·설명·대표 사진", async () => {
  const db = testDb();
  await addMedia(db, "a"); await addMedia(db, "b");
  const r = await savePost(db, "gallery", { title: "야유회", date: "2026-12-06", images: [{ path: "/media/posts/b.webp", alt: "단체 사진" }, { path: "/media/posts/a.webp", alt: "점심" }] }, "draft", "u1");
  assert.ok(r.ok);
  const id = (r as { id: string }).id;
  let g = await getAdminPost(db, "gallery", id);
  assert.deepEqual(g!.images, [{ path: "/media/posts/b.webp", alt: "단체 사진" }, { path: "/media/posts/a.webp", alt: "점심" }]);
  assert.equal(g!.post.status, "draft"); assert.equal(g!.post.publishedAt, null);
  const cover = await db.select().from(schema.media).all();
  assert.equal(g!.post.coverMediaId, cover.find((m) => m.storageKey === "posts/b.webp")!.id);
  const u = await savePost(db, "gallery", { title: "야유회(수정)", date: "2026-12-06", images: [{ path: "/media/posts/a.webp", alt: "점심 식사" }] }, "published", "u1", id, 1);
  assert.ok(u.ok);
  g = await getAdminPost(db, "gallery", id);
  assert.equal(g!.post.title, "야유회(수정)"); assert.equal(g!.post.version, 2); assert.ok(g!.post.publishedAt);
  assert.equal(g!.images.length, 1);
  const stale = await savePost(db, "gallery", { title: "충돌", date: "2026-12-06" }, "draft", "u1", id, 1);
  assert.ok(!stale.ok && "conflict" in stale);
  assert.equal((await listAdminPosts(db, "gallery")).length, 1);
  assert.ok(await deletePost(db, "gallery", id));
  assert.equal((await listAdminPosts(db, "gallery")).length, 0);
  assert.equal(await getAdminPost(db, "gallery", id), null);
  assert.equal(await deletePost(db, "gallery", id), false);
});

test("글 저장: 올리지 않은 사진·다른 게시판 글은 거절", async () => {
  const db = testDb();
  const miss = await savePost(db, "news", { title: "t", date: "2026-12-06", images: [{ path: "/media/posts/none.webp", alt: "x" }] }, "draft", "u1");
  assert.ok(!miss.ok && (miss as any).errors["images.0.path"]);
  const ok = await savePost(db, "news", { title: "t", date: "2026-12-06" }, "published", "u1");
  const id = (ok as { id: string }).id;
  assert.ok(!(await savePost(db, "gallery", { title: "t", date: "2026-12-06" }, "draft", "u1", id)).ok, "다른 게시판으로는 수정 불가");
  assert.equal(await deletePost(db, "gallery", id), false);
});

test("사진 정리: 글에 안 붙은 24시간 지난 사진만 지운다", async () => {
  const db = testDb();
  const old = new Date(Date.now() - 48 * 3600e3).toISOString();
  await addMedia(db, "used", old); await addMedia(db, "orphan-old", old); await addMedia(db, "orphan-new");
  await savePost(db, "news", { title: "t", date: "2026-12-06", images: [{ path: "/media/posts/used.webp", alt: "x" }] }, "published", "u1");
  const deleted: string[] = [];
  const n = await sweepPostMedia(db, { delete: async (k: string[]) => { deleted.push(...k); } } as unknown as R2Bucket);
  assert.equal(n, 1); assert.deepEqual(deleted, ["posts/orphan-old.webp"]);
  assert.equal((await db.select().from(schema.media).all()).length, 2);
});
