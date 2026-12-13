import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "../src/db/schema";
import type { Db } from "../src/content/store";
import { addFileRow, findFormByCode, getAdminForm, getPublicFile, listAdminForms, listForms, saveForm, sweepPostFiles } from "../src/content/forms";
import { deletePost } from "../src/content/posts";
import { FORM_CATEGORIES, categoryByName, codeOrder, contentDisposition, decodeForm, downloadName, encodeForm, groupFormFiles, parseFormFile, sniffDoc, validateForm } from "../src/lib/forms";

function testDb() {
  const s = new DatabaseSync(":memory:");
  s.exec("PRAGMA foreign_keys = ON");
  const dir = new URL("../migrations/", import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".sql")).sort()) s.exec(readFileSync(new URL(f, dir), "utf8").replaceAll("--> statement-breakpoint", ""));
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
const file = (db: Db, ext: "hwp" | "pdf" | "hwpx", n = "a") => addFileRow(db, { ext, name: `${n}.${ext}`, storageKey: `files/${n}.${ext}`, bytes: 10, sha256: n });

test("카테고리 8개: 탭 이름·번호 머리글자", () => {
  assert.deepEqual(FORM_CATEGORIES.map((c) => c.label), ["교회", "목사", "시찰회→노회", "부서→노회", "산하기관", "헌의부", "재판", "발급서류", "서식원본파일"]);
  assert.equal(FORM_CATEGORIES.map((c) => c.code).join(""), "가나다라마바사아원");
  assert.equal(categoryByName("라. 상비부 각부 및 각 특별위원회에서 노회로")?.slug, "committee");
});

test("자료 파일명 분석: 카테고리·번호·서식명·확장자, 규칙에 안 맞으면 null", () => {
  assert.deepEqual(parseFormFile("[가. 교회] 가-01_교회 설립 인가 청원서.hwp"), { category: "church", code: "가-01", title: "교회 설립 인가 청원서", ext: "hwp" });
  assert.equal(parseFormFile("[라. 상비부 각부 및 각 특별위원회에서 노회로] 라-01_( )부 보고서.pdf")?.title, "( )부 보고서");
  assert.equal(parseFormFile("[사. 재판] 사-02_상소장(1).hwpx")?.title, "상소장(1)");
  assert.equal(parseFormFile("[가. 교회] 나-01_틀림.hwp"), null, "카테고리와 번호 머리글자가 다름");
  assert.equal(parseFormFile("메모.txt"), null);
  assert.equal(parseFormFile("[가. 교회] 가-1_짧은번호.hwp"), null);
});

test("같은 서식의 파일 묶기와 번호 순서", () => {
  const names = ["[나. 목사] 나-02_목사 고시 청원서.pdf", "[가. 교회] 가-01_교회 설립 인가 청원서.hwp", "[가. 교회] 가-01_교회 설립 인가 청원서.pdf", "[나. 목사] 나-02_목사 고시 청원서.hwpx", "이상한이름.hwp"];
  const g = groupFormFiles(names.map((name) => ({ name })));
  assert.deepEqual(g.groups.map((x) => [x.code, Object.keys(x.files).sort()]), [["가-01", ["hwp", "pdf"]], ["나-02", ["hwpx", "pdf"]]]);
  assert.deepEqual(g.rejected.map((r) => r.name), ["이상한이름.hwp"]);
  assert.ok(codeOrder("가-30") < codeOrder("나-01"));
});

test("파일 내용 확인(매직 바이트): pdf·hwp·hwpx, 그 밖은 거절", () => {
  const pad = (a: number[], n = 64) => Uint8Array.from([...a, ...new Array(n - a.length).fill(0)]);
  assert.equal(sniffDoc(Uint8Array.from(Buffer.from("%PDF-1.7\n....."))), "pdf");
  assert.equal(sniffDoc(pad([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])), "hwp");
  const zip = pad([0x50, 0x4b, 3, 4]); zip.set(Buffer.from("mimetype"), 30);
  assert.equal(sniffDoc(zip), "hwpx");
  const plainZip = pad([0x50, 0x4b, 3, 4]); plainZip.set(Buffer.from("word/doc"), 30);
  assert.equal(sniffDoc(plainZip), null, "mimetype 항목이 없는 ZIP 은 hwpx 가 아니다");
  assert.equal(sniffDoc(Uint8Array.from(Buffer.from("<html>"))), null);
  assert.equal(sniffDoc(new Uint8Array(0)), null);
});

test("내려받기 헤더: 한글 파일명을 UTF-8 로 담고 줄바꿈·따옴표는 막는다", () => {
  const h = contentDisposition("가-01_교회 설립.hwp");
  assert.match(h, /^attachment; filename="[\x20-\x7e]+"; filename\*=UTF-8''%EA%B0%80-01_/);
  assert.ok(!/[\r\n]/.test(contentDisposition('a\r\nb".hwp')));
  assert.ok(contentDisposition("a.pdf", true).startsWith("inline;"));
  assert.equal(downloadName("가-01", "a/b:c", "pdf"), "가-01_a_b_c.pdf");
});

test("서식 값: 본문 JSON 왕복, 검증(제목·카테고리·번호·머리글자·설명)", () => {
  const m = { category: "church", code: "가-01", note: "참고" };
  assert.deepEqual(decodeForm(encodeForm(m)), m);
  assert.equal(decodeForm("아무 글"), null);
  assert.ok(validateForm({ title: "t", category: "church", code: "가-01" }).ok);
  for (const bad of [{ title: "", category: "church", code: "가-01" }, { title: "t", category: "x", code: "가-01" }, { title: "t", category: "church", code: "나-01" }, { title: "t", category: "church", code: "가1" }, { title: "t", category: "church", code: "가-01", note: 'a"b' }]) assert.ok(!validateForm(bad).ok, JSON.stringify(bad));
});

test("서식 저장: 파일 붙이기·번호 중복 거절·수정·삭제 후 안 보임", async () => {
  const db = testDb();
  const a = await file(db, "hwp", "h1"), b = await file(db, "pdf", "p1");
  const r = await saveForm(db, { title: "교회 설립 인가 청원서", category: "church", code: "가-01" }, [a, b], "published", "admin-1");
  assert.ok(r.ok);
  const id = r.ok ? r.id : "";
  const got = await getAdminForm(db, id);
  assert.deepEqual(got?.files.map((f) => f.ext), ["hwp", "pdf"]);
  const dup = await saveForm(db, { title: "다른 이름", category: "church", code: "가-01" }, [await file(db, "hwp", "h2")], "published", "admin-1");
  assert.ok(!dup.ok && dup.errors?.code, "같은 번호");
  assert.ok(!(await saveForm(db, { title: "x", category: "church", code: "가-02" }, [], "published", "admin-1")).ok, "파일 없이는 저장 못 함");
  assert.ok(!(await saveForm(db, { title: "x", category: "church", code: "가-02" }, [await file(db, "pdf", "p2"), await file(db, "pdf", "p3")], "published", "admin-1")).ok, "같은 형식 두 개");
  const p2 = await file(db, "pdf", "p9");
  const upd = await saveForm(db, { title: "교회 설립 인가 청원서(개정)", category: "church", code: "가-01" }, [a, p2], "published", "admin-1", id, got!.version);
  assert.ok(upd.ok);
  const after = await getAdminForm(db, id);
  assert.equal(after?.title, "교회 설립 인가 청원서(개정)");
  assert.deepEqual(after?.files.map((f) => f.id).sort(), [a, p2].sort());
  const stale = await saveForm(db, { title: "x", category: "church", code: "가-01" }, [a], "published", "admin-1", id, 1);
  assert.ok(!stale.ok && stale.conflict, "버전이 다르면 충돌");
  assert.equal((await findFormByCode(db, "church", "가-01"))?.id, id);
  assert.ok(await deletePost(db, "forms", id));
  assert.equal((await listAdminForms(db)).length, 0);
  assert.equal(await getPublicFile(db, a), undefined, "삭제된 서식의 파일은 내려받을 수 없다");
});

test("방문자 목록: 게시본만, 카테고리·검색·번호 순·쪽 나누기, 임시저장 파일은 비공개", async () => {
  const db = testDb();
  const mk = async (title: string, category: string, code: string, status: "draft" | "published") => {
    const f = await file(db, "pdf", `f${title}`);
    const r = await saveForm(db, { title, category, code }, [f], status, "admin-1");
    return { f, id: r.ok ? r.id : "" };
  };
  const x2 = await mk("둘째", "church", "가-02", "published");
  await mk("첫째", "church", "가-01", "published");
  await mk("목사서식", "pastor", "나-01", "published");
  const draft = await mk("임시", "church", "가-03", "draft");
  const all = await listForms(db, { category: "church" });
  assert.deepEqual(all.rows.map((r) => r.code), ["가-01", "가-02"], "번호 순, 임시저장 제외");
  assert.deepEqual((await listForms(db, { q: "목사" })).rows.map((r) => r.code), ["나-01"]);
  assert.deepEqual((await listForms(db, { q: "가-02" })).rows.map((r) => r.title), ["둘째"]);
  assert.equal((await listForms(db, {})).total, 3);
  assert.equal((await listForms(db, { category: "church", size: 10, page: 9 })).page, 1);
  assert.ok(await getPublicFile(db, x2.f));
  assert.equal(await getPublicFile(db, draft.f), undefined);
});

test("파일 정리: 붙지 않은 파일은 24시간 뒤 지우고, 다른 행이 같은 내용을 쓰면 R2 객체는 남긴다", async () => {
  const db = testDb();
  const keep = await file(db, "pdf", "same");
  await saveForm(db, { title: "t", category: "church", code: "가-01" }, [keep], "published", "admin-1");
  await addFileRow(db, { ext: "pdf", name: "same.pdf", storageKey: "files/same.pdf", bytes: 10, sha256: "same" });
  await addFileRow(db, { ext: "hwp", name: "gone.hwp", storageKey: "files/gone.hwp", bytes: 10, sha256: "gone" });
  const deleted: string[] = [];
  const bucket = { delete: async (k: string[]) => { deleted.push(...k); } } as unknown as R2Bucket;
  assert.equal(await sweepPostFiles(db, bucket, Date.now()), 0, "방금 올린 것은 그대로");
  assert.equal(await sweepPostFiles(db, bucket, Date.now() + 25 * 3600_000), 2);
  assert.deepEqual(deleted, ["files/gone.hwp"], "쓰이는 same.pdf 는 R2 에서 지우지 않는다");
});

test("백업: 서식 파일 표와 R2 키(docKeys)를 담고, 삭제된 서식의 파일은 빼며, 복원 SQL에도 들어간다", async () => {
  const { memoryDb } = await import("./helpers-db");
  const { collectBackup } = await import("../src/lib/backup");
  const { restoreStatements } = await import("../scripts/lib/restore.mjs");
  const { db, query } = memoryDb();
  db.exec(`
    INSERT INTO posts (id, board, date, title, body, status) VALUES ('f1', 'forms', '2026-12-11', '서식', '{"category":"church","code":"가-01"}', 'published');
    INSERT INTO posts (id, board, date, title, status, deleted_at) VALUES ('f2', 'forms', '2026-12-11', '지운 서식', 'hidden', '2026-12-12');
    INSERT INTO post_files (id, post_id, ext, name, storage_key, bytes, sha256) VALUES ('a', 'f1', 'pdf', 'a.pdf', 'files/${"a".repeat(32)}.pdf', 5, 'x'), ('b', 'f2', 'pdf', 'b.pdf', 'files/${"b".repeat(32)}.pdf', 5, 'y');
  `);
  const out = await collectBackup(query);
  assert.deepEqual(out.tables.post_files.map((r) => r.id), ["a"]);
  assert.deepEqual(out.docKeys, [`files/${"a".repeat(32)}.pdf`]);
  const sql = restoreStatements(out.tables, { replace: false }).join("\n");
  assert.match(sql, /INSERT OR REPLACE INTO post_files/);
  assert.ok(sql.indexOf("INTO posts") < sql.indexOf("INTO post_files"), "글을 먼저 넣고 파일을 넣는다(외래키)");
});

test("노회 서식 연결: 고정 탭 묶음·색 띠 패널·사용 켜기 칸·옛 주소 이동·서식 파일 공개 경로", async () => {
  const { FORMS_GROUP } = await import("../src/lib/forms");
  const { defsOfPage, getDef } = await import("../src/content/registry");
  const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  assert.equal(FORMS_GROUP.children.length, 9);
  assert.equal(FORMS_GROUP.children[8].label, "서식원본파일", "9번째 탭");
  assert.equal(FORMS_GROUP.children[0].href, "/forms?s=church");
  assert.deepEqual(defsOfPage("/forms").map((d) => d.key), ["setting:banner:presbytery"], "/forms 화면의 편집 패널은 색 띠(영문 이름·배경 사진)");
  assert.match(read("components/site/page-template.tsx"), /pathname\.startsWith\("\/forms"\) \? \(tabs \? \{ \.\.\.FORMS_GROUP, children: tabs \} : FORMS_GROUP\)/, "기본은 고정 탭, 노회 서식 사이트에서 가져올 때는 그쪽 분류 탭");
  assert.match(read("app/p/[...slug]/page.tsx"), /name === "presbytery"\) permanentRedirect\("\/forms"\)/);
  assert.match(read("app/forms/page.tsx"), /\.presbytery\) notFound\(\)/, "사용을 켜지 않은 교회에서는 열리지 않는다");
  const dl = read("app/files/[id]/route.ts");
  assert.match(dl, /x-content-type-options/);
  assert.match(dl, /f\.ext === "pdf" && .*view/, "PDF 만 브라우저에서 바로 열기를 허용");
  assert.match(read("app/api/admin/upload-file/route.ts"), /sniffDoc/);
});

test("서식 원본 파일: 이름으로 알아보고(강원노회_서식.hwp) 9번째 카테고리에 번호 원-01 로 들어간다", () => {
  for (const n of ["강원노회_서식.hwp", "강원노회 서식.hwpx", "강원노회_서식.pdf"]) assert.equal(parseFormFile(n)?.category, "original", n);
  const p = parseFormFile("강원노회_서식.hwp")!;
  assert.equal(p.code, "원-01");
  assert.ok(validateForm({ title: p.title, category: p.category, code: p.code, note: p.note }).ok);
  assert.equal(parseFormFile("강원노회_서식(복사).hwp"), null);
});

test("검색은 8개 카테고리 전체에서 찾는다(교회 탭에서 '목사'로 찾아도 목사 서식이 나온다)", async () => {
  const db = testDb();
  for (const [t, c, code] of [["교회 폐지 청원서", "church", "가-04"], ["목사 고시 청원서", "pastor", "나-02"], ["재판 연기 청원서", "trial", "사-14"]] as const)
    await saveForm(db, { title: t, category: c, code }, [await file(db, "pdf", code)], "published", "admin-1");
  assert.deepEqual((await listForms(db, { q: "청원서" })).rows.map((r) => r.code), ["가-04", "나-02", "사-14"]);
  assert.deepEqual((await listForms(db, { q: "폐지" })).rows.map((r) => r.title), ["교회 폐지 청원서"]);
  assert.match(readFileSync(new URL("../app/forms/page.tsx", import.meta.url), "utf8"), /category: q \? undefined : cat\.slug/);
});

test("서식 표: 줄에 마우스를 올리면 바탕색이 표시된다", () => {
  assert.match(readFileSync(new URL("../app/globals.css", import.meta.url), "utf8"), /\.fm-row:hover \{ background:/);
});

test("서식 표: 마우스를 따라 미끄러지는 바탕 막대(RowGlide) — 마우스·움직임 허용일 때만, 표를 벗어나면 사라진다", () => {
  const src = readFileSync(new URL("../components/site/row-glide.tsx", import.meta.url), "utf8");
  assert.match(src, /hover: hover\) and \(prefers-reduced-motion: no-preference/);
  assert.match(src, /pointerType !== "mouse"/);
  assert.match(src, /pointerleave/);
  assert.match(readFileSync(new URL("../components/site/forms-list.tsx", import.meta.url), "utf8"), /<RowGlide>/);
  assert.match(readFileSync(new URL("../app/globals.css", import.meta.url), "utf8"), /\.fm-glide-bar \{[^}]*transition: transform/);
});

test("온라인 헌금: 다른 계좌 카드는 한 줄에 2개(1x2), 휴대폰은 1열", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.of-others \{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /@media \(max-width: 640px\) \{ \.of-others \{ grid-template-columns: 1fr; \} \}/);
});

test("교회소식 최신 글·이번 주 주보 카드: 굵은 짙은 테두리, 호버 #ccc8c8, 홈과 같은 물결(quick-ripple) 두 겹", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.nw-feature, \.bl-latest \{[^}]*overflow: hidden; border: 2px solid color-mix\(in srgb, var\(--primary\) 45%, #000\)/);
  assert.match(css, /\.bl-latest:hover, \.bl-latest:focus-visible \{ background: #ccc8c8; \}/);
  assert.match(css, /\.nw-feature:hover::before[^}]*animation: quick-ripple 1\.5s ease-out infinite/);
  assert.match(css, /\.bl-latest:hover::after[^}]*animation: quick-ripple 1\.5s ease-out \.5s infinite/);
  assert.match(css, /@keyframes quick-ripple/);
});

test("목록 줄(.nw-item)·주보 일반 카드(.bl-card)도 호버 #ccc8c8 + 물결 두 겹", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.nw-item:hover, \.nw-item:focus-visible, \.bl-card:hover, \.bl-card:focus-visible \{ background: #ccc8c8; \}/);
  assert.match(css, /\.bl-card:hover::before[^}]*animation: quick-ripple 1\.5s ease-out infinite/);
  assert.match(css, /\.nw-item:hover::after[^}]*animation: quick-ripple 1\.5s ease-out \.5s infinite/);
});

test("페이지 상단 탭(.tabs a): 호버 #ccc8c8 + 물결 두 겹, 현재 탭 제외", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.tabs a:not\(\[aria-current="page"\]\):hover, \.tabs a:not\(\[aria-current="page"\]\):focus-visible \{ background: #ccc8c8; \}/);
  assert.match(css, /\.tabs a:not\(\[aria-current="page"\]\):hover::after[^}]*quick-ripple 1\.5s ease-out \.5s infinite/);
});

test("갤러리 연도 탭(.yr-tabs a): 호버 #ccc8c8 + 물결 두 겹, 현재 탭 제외", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /\.yr-tabs a:not\(\[aria-current="page"\]\):hover, \.yr-tabs a:not\(\[aria-current="page"\]\):focus-visible \{ background: #ccc8c8; \}/);
  assert.match(css, /\.yr-tabs a:not\(\[aria-current="page"\]\):hover::before[^}]*quick-ripple 1\.5s ease-out infinite/);
});
