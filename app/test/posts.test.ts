import assert from "node:assert/strict";
import { test } from "node:test";
import { C } from "../src/db/schema";
import { memoryMedia, memoryStore } from "./helpers-store";
import type { MemoryStore } from "../src/server/memory-store";
import { deletePost, getAdminPost, listAdminPosts, savePost, sweepPostMedia, validatePost } from "../src/content/posts";
import type { Db } from "../src/content/store";

const testDb = () => memoryStore();

const addMedia = async (db: MemoryStore, name: string, at = new Date().toISOString()) =>
  db.set(C.media, `posts~${name}.webp`, { storageKey: `posts/${name}.webp`, thumbKey: null, mime: "image/webp", width: null, height: null, bytes: 10, sha256: name, alt: null, refs: 0, createdAt: at });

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
  assert.equal(g!.post.cover?.key, "posts/b.webp");
  assert.equal(g!.post.photoCount, 2);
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
  const db = testDb(), bucket = memoryMedia();
  const old = new Date(Date.now() - 48 * 3600e3).toISOString();
  await addMedia(db, "used", old); await addMedia(db, "orphan-old", old); await addMedia(db, "orphan-new");
  for (const n of ["used", "orphan-old", "orphan-new"]) await bucket.put(`posts/${n}.webp`, new Uint8Array([1]), "image/webp");
  await savePost(db, "news", { title: "t", date: "2026-12-06", images: [{ path: "/media/posts/used.webp", alt: "x" }] }, "published", "u1");
  const n = await sweepPostMedia(db, bucket);
  assert.equal(n, 1);
  assert.equal(await bucket.head("posts/orphan-old.webp"), null);
  assert.ok(await bucket.head("posts/used.webp"));
  assert.equal((await db.list(C.media)).length, 2);
});

test("글에서 뺀 사진은 정리 대상이 되고, 다른 글이 쓰는 사진은 남는다", async () => {
  const db = testDb(), bucket = memoryMedia();
  const old = new Date(Date.now() - 48 * 3600e3).toISOString();
  await addMedia(db, "shared", old); await addMedia(db, "solo", old);
  for (const n of ["shared", "solo"]) await bucket.put(`posts/${n}.webp`, new Uint8Array([1]), "image/webp");
  const img = (n: string) => ({ path: `/media/posts/${n}.webp`, alt: "x" });
  const a = await savePost(db, "gallery", { title: "a", date: "2026-12-06", images: [img("shared"), img("solo")] }, "published", "u1");
  await savePost(db, "gallery", { title: "b", date: "2026-12-06", images: [img("shared")] }, "published", "u1");
  await savePost(db, "gallery", { title: "a", date: "2026-12-06", images: [] }, "published", "u1", (a as { id: string }).id, 1);
  assert.equal(await sweepPostMedia(db, bucket), 1);
  assert.equal(await bucket.head("posts/solo.webp"), null);
  assert.ok(await bucket.head("posts/shared.webp"));
});
