import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "../src/db/schema";
import { getAdminPost, listAdminPosts, savePost, unpublishPost } from "../src/content/posts";
import type { Db } from "../src/content/store";
import { afterSave, postButtons, TOAST_MS } from "../src/lib/post-flow";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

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

test("단추 구성: 게시된 글 고치기는 '고쳐서 게시하기' 하나, 새 글·임시저장 글은 게시하기 + 임시저장", () => {
  assert.deepEqual(postButtons({ id: "p1", status: "published" }), { publishLabel: "고쳐서 게시하기", showDraft: false });
  assert.deepEqual(postButtons({ id: undefined, status: "draft" }), { publishLabel: "게시하기", showDraft: true });
  assert.deepEqual(postButtons({ id: "p2", status: "draft" }), { publishLabel: "게시하기", showDraft: true });
});

test("저장 뒤: 게시하면 방문자 상세 화면으로 이동, 임시저장·오류는 이동하지 않는다. 토스트는 2초", () => {
  assert.equal(TOAST_MS, 2000);
  assert.deepEqual(afterSave("news", "abc", "published"), { text: "게시했습니다. 방문자 화면으로 이동합니다.", to: "/news/abc" });
  assert.deepEqual(afterSave("gallery", "x y", "published").to, "/gallery/x%20y");
  assert.deepEqual(afterSave("news", "abc", "draft"), { text: "임시저장했습니다. 방문자에게는 아직 보이지 않습니다.", to: null });
});

test("내리기: 게시된 글을 임시저장으로 되돌린다(글·사진은 그대로, 버전 올림). 없는 글·다른 게시판은 거절", async () => {
  const db = testDb();
  const r = await savePost(db, "news", { title: "소식", date: "2026-12-06" }, "published", "u1");
  const id = (r as { id: string }).id;
  assert.equal(await unpublishPost(db, "gallery", id), false, "다른 게시판");
  assert.equal(await unpublishPost(db, "news", "nope"), false);
  assert.equal(await unpublishPost(db, "news", id), true);
  const g = await getAdminPost(db, "news", id);
  assert.equal(g!.post.status, "draft"); assert.equal(g!.post.version, 2); assert.equal(g!.post.title, "소식");
  assert.equal((await listAdminPosts(db, "news"))[0].status, "draft");
});

test("글 쓰기 화면: 방문자 화면 링크 없음, 토스트 후 이동, 목록에 내리기 단추", () => {
  const form = read("components/admin/post-form.tsx");
  assert.ok(!form.includes("방문자 화면에서 보기"), "링크 삭제");
  assert.match(form, /postButtons\(/);
  assert.match(form, /afterSave\(/);
  assert.match(form, /location\.replace/);
  assert.match(form, /<Toast /);
  assert.match(form, /export function UnpublishPostButton/);
  assert.match(read("components/site/toast.tsx"), /role="status"/);
  assert.match(read("app/admin/board/[board]/page.tsx"), /UnpublishPostButton/);
  assert.match(read("src/content/actions.ts"), /export async function unpublishPostAction/);
});

test("글 상세 위쪽 관리 바: 글을 볼 때만 '목록으로'(그 게시판 목록) 단추가 있다", () => {
  const bar = read("components/admin/board-bar.tsx");
  assert.match(bar, /\{postId && <a className="btn" href=\{`\/\$\{board\}`\}>목록으로<\/a>\}/);
});

test("토스트는 화면 한가운데에 뜬다(아래쪽이 아님)", () => {
  const css = read("app/globals.css");
  const rule = /\.toast \{([^}]*)\}/.exec(css)![1];
  assert.match(rule, /top:\s*50%/);
  assert.match(rule, /left:\s*50%/);
  assert.match(rule, /translate\(-50%, -50%\)/);
  assert.ok(!/bottom:/.test(rule), "아래 고정 없음");
  assert.match(css, /@keyframes toast-in \{[^}]*translate\(-50%, calc\(-50% \+ 12px\)\)/);
});

test("파일 한 칸에 여러 개: 사진·PDF를 고른 순서대로 처리, PDF는 쓸 수 있는 게시판에서만, 그 밖은 건너뜀", async () => {
  const { planUploads } = await import("../src/lib/post-flow");
  const f = (name: string, type: string) => ({ name, type });
  const files = [f("a.jpg", "image/jpeg"), f("문서.PDF", "application/pdf"), f("b.png", "image/png"), f("x.txt", "text/plain"), f("scan.pdf", "")];
  assert.deepEqual(planUploads(files, true), { items: [{ index: 0, kind: "image" }, { index: 1, kind: "pdf" }, { index: 2, kind: "image" }, { index: 4, kind: "pdf" }], skipped: ["x.txt"] });
  assert.deepEqual(planUploads(files, false), { items: [{ index: 0, kind: "image" }, { index: 2, kind: "image" }], skipped: ["문서.PDF", "x.txt", "scan.pdf"] });
  assert.deepEqual(planUploads([], true), { items: [], skipped: [] });
});

test("글 쓰기 화면: 파일 입력은 한 칸(사진·PDF 여러 개), 따로 있던 PDF 칸은 없다", () => {
  const form = read("components/admin/post-form.tsx");
  assert.equal((form.match(/type="file"/g) ?? []).length, 1);
  assert.ok(!form.includes("pdfRef"));
  assert.match(form, /planUploads\(/);
  assert.match(form, /multiple/);
  assert.match(form, /accept=\{pdf \? "image\/\*,application\/pdf" : "image\/\*"\}/);
});
