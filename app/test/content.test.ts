import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "../src/db/schema";
import { describeChanges } from "../src/content/diff";
import { hashValue, stableStringify } from "../src/content/hash";
import { getDef } from "../src/content/registry";
import { discardDrafts, draftsOnPage, listDrafts, listRevisions, publishDrafts, readDraft, readPublished, REVISION_KEEP, restoreRevisionAsDraft, saveDraft, type Db } from "../src/content/store";
import { validateContent } from "../src/content/validate";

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

const GREETING = "setting:greeting";
const STAFF = "list:staff";
const good = { title: "환영합니다", body: "첫 문단\n\n둘째 문단", name: "홍길동", role: "담임목사" };

test("검증: 정리·글자 수·필수·선언 밖 항목 버림", () => {
  const def = getDef(GREETING)!;
  const r = validateContent(def, { ...good, title: "  제목\n줄바꿈  ", extra: "x", photo: "" });
  assert.ok(r.ok);
  assert.deepEqual(r.ok && r.value, { title: "제목 줄바꿈", body: "첫 문단\n\n둘째 문단", name: "홍길동", role: "담임목사" });
  const bad = validateContent(def, { body: "가".repeat(3001), title: "가".repeat(61) });
  assert.ok(!bad.ok);
  assert.match((!bad.ok && bad.errors.body) || "", /3000자/);
  const missing = validateContent(getDef(STAFF)!, [{ role: "직분만" }]);
  assert.match((!missing.ok && missing.errors["0.name"]) || "", /입력/); // 필수 항목
  assert.match((!bad.ok && bad.errors.title) || "", /60자/);
});

test("검증: 사진 주소는 /media/ 아래 안전한 경로만", () => {
  const def = getDef(GREETING)!;
  for (const photo of ["http://evil/x.png", "/media/../etc", "/media/other/a.webp", "javascript:1"]) assert.ok(!validateContent(def, { ...good, photo }).ok, photo);
  assert.ok(validateContent(def, { ...good, photo: "/media/site/greeting.webp" }).ok);
});

test("검증: 목록은 빈 행을 버리고 행 번호로 오류를 알려 준다", () => {
  const def = getDef(STAFF)!;
  const r = validateContent(def, [{ name: "가" }, { name: "", role: "" }, { name: "나", role: "장로" }]);
  assert.ok(r.ok && (r.value as unknown[]).length === 2);
  const e = validateContent(def, [{ name: "가" }, { role: "직분만" }]);
  assert.ok(!e.ok && e.errors["1.name"]);
  assert.ok(!validateContent(def, "문자열").ok);
});

test("해시: 키 순서가 달라도 같다", async () => {
  assert.equal(stableStringify({ b: 1, a: [1, { d: 2, c: 3 }] }), stableStringify({ a: [1, { c: 3, d: 2 }], b: 1 }));
  assert.equal(await hashValue({ a: 1, b: 2 }), await hashValue({ b: 2, a: 1 }));
});

test("초안 → 저장: 저장 전에는 게시본이 그대로, 저장하면 바뀌고 초안이 사라진다", async () => {
  const db = testDb();
  const def = getDef(GREETING)!;
  assert.equal(await readPublished(db, def), undefined);
  assert.ok((await publishDrafts(db, "/about", "u1")).ok === false); // 변경 없음
  const s1 = await saveDraft(db, GREETING, good, 0, "u1");
  assert.ok(s1.ok && s1.version === 1);
  assert.equal(await readPublished(db, def), undefined, "저장 전에는 방문자 값이 그대로");
  const s2 = await saveDraft(db, GREETING, { ...good, title: "수정" }, 1, "u1");
  assert.ok(s2.ok && s2.version === 2);
  const p = await publishDrafts(db, "/about", "u1");
  assert.ok(p.ok);
  assert.equal((await readPublished(db, def) as any).title, "수정");
  assert.equal(await readDraft(db, GREETING), undefined);
  assert.equal((await listRevisions(db, GREETING)).length, 1);
});

test("저장본과 같아지면 초안이 지워진다", async () => {
  const db = testDb();
  await saveDraft(db, GREETING, good, 0, "u1");
  await publishDrafts(db, "/about", "u1");
  const a = await saveDraft(db, GREETING, { ...good, title: "다름" }, 0, "u1");
  assert.ok(a.ok && a.version === 1);
  const b = await saveDraft(db, GREETING, good, 1, "u1");
  assert.ok(b.ok && b.version === 0);
  assert.equal((await listDrafts(db)).length, 0);
});

test("충돌: 오래된 버전으로 저장하면 거절, 저장 사이에 게시본이 바뀌면 적용 거절", async () => {
  const db = testDb();
  await saveDraft(db, GREETING, good, 0, "u1");
  const stale = await saveDraft(db, GREETING, { ...good, title: "다른 창" }, 0, "u1");
  assert.ok(!stale.ok && stale.code === "conflict");
  // 편집 중에 게시본이 바뀐 상황: 초안의 baseHash와 현재 게시본이 어긋남
  await db.insert(schema.siteSettings).values({ key: "greeting", value: { body: "누가 직접 바꿈" } });
  const p = await publishDrafts(db, "/about", "u1");
  assert.ok(!p.ok && p.code === "conflict");
  assert.equal((await readPublished(db, getDef(GREETING)!) as any).body, "누가 직접 바꿈");
  assert.equal((await listDrafts(db)).length, 1, "거절되면 초안은 남는다");
});

test("잘못된 키·값은 저장되지 않는다", async () => {
  const db = testDb();
  const k = await saveDraft(db, "setting:../admin", good, 0, "u1");
  assert.ok(!k.ok && k.code === "unknown_key");
  const v = await saveDraft(db, GREETING, { ...good, body: "가".repeat(3001) }, 0, "u1");
  assert.ok(!v.ok && v.code === "invalid" && v.errors?.body);
  assert.equal((await listDrafts(db)).length, 0);
});

test("목록: 통째로 교체, 순서 유지, 줄이기·비우기", async () => {
  const db = testDb();
  const def = getDef(STAFF)!;
  const rows = [{ name: "가" }, { name: "나", role: "장로" }, { name: "다" }];
  await saveDraft(db, STAFF, rows, 0, "u1");
  await publishDrafts(db, "/about/staff", "u1");
  assert.deepEqual((await readPublished(db, def) as any[]).map((r) => r.name), ["가", "나", "다"]);
  await saveDraft(db, STAFF, [rows[2], rows[0]], 0, "u1");
  await publishDrafts(db, "/about/staff", "u1");
  assert.deepEqual((await readPublished(db, def) as any[]).map((r) => r.name), ["다", "가"]);
  await saveDraft(db, STAFF, [], 0, "u1");
  await publishDrafts(db, "/about/staff", "u1");
  assert.deepEqual(await readPublished(db, def), []);
});

test("한 화면 저장은 전부 아니면 전무 (다른 화면 초안은 건드리지 않음)", async () => {
  const db = testDb();
  await saveDraft(db, GREETING, good, 0, "u1");
  await saveDraft(db, STAFF, [{ name: "가" }], 0, "u1");
  const p = await publishDrafts(db, "/about", "u1");
  assert.ok(p.ok && p.keys.length === 1);
  assert.equal((await listDrafts(db)).map((d) => d.key).join(), STAFF);
  assert.equal(await discardDrafts(db, "/about/staff"), 1);
  assert.equal((await listDrafts(db)).length, 0);
});

test("이전 버전: 최근 20개만 보관, 복원은 초안으로 돌아온다", async () => {
  const db = testDb();
  for (let i = 0; i < REVISION_KEEP + 5; i++) {
    const cur = await readDraft(db, GREETING);
    const r = await saveDraft(db, GREETING, { ...good, title: `v${i}` }, cur?.version ?? 0, "u1");
    assert.ok(r.ok);
    assert.ok((await publishDrafts(db, "/about", "u1")).ok);
  }
  const revs = await listRevisions(db, GREETING);
  assert.equal(revs.length, REVISION_KEEP);
  assert.equal((revs[0].value as any).title, `v${REVISION_KEEP + 4}`, "가장 최근이 먼저");
  assert.equal((revs[REVISION_KEEP - 1].value as any).title, "v5");
  const old = revs[3];
  const r = await restoreRevisionAsDraft(db, GREETING, old.id, "u1");
  assert.ok(r.ok);
  assert.equal((await readDraft(db, GREETING))?.value && ((await readDraft(db, GREETING))!.value as any).title, (old.value as any).title);
  assert.equal(((await readPublished(db, getDef(GREETING)!)) as any).title, `v${REVISION_KEEP + 4}`, "복원만으로는 적용되지 않음");
});

test("바뀐 항목 요약", () => {
  const def = getDef(GREETING)!;
  const c = describeChanges(def, { ...good }, { ...good, title: "새 제목", role: undefined as any });
  assert.deepEqual(c.map((x) => x.label), ["인사말(교회소개) · 제목", "인사말(교회소개) · 직분"]);
  assert.equal(c[1].after, "(비어 있음)");
  assert.deepEqual(describeChanges(def, good, { ...good }), []);
});

test("인사말 초안: 홈 인사말과 교회소개 인사말은 서로 완전히 별개(한쪽 초안·저장·버리기가 다른 쪽에 영향 없음)", async () => {
  const db = testDb();
  assert.ok((await saveDraft(db, "setting:home-greeting", { title: "홈 제목", body: "홈 본문" }, 0, "u1")).ok);
  assert.equal((await draftsOnPage(db, "/")).length, 1);
  assert.equal((await draftsOnPage(db, "/about")).length, 0, "홈 초안이 교회소개에 보이지 않는다");
  assert.ok((await saveDraft(db, "setting:greeting", { title: "소개 제목", body: "소개 본문" }, 0, "u1")).ok);
  assert.equal((await draftsOnPage(db, "/about")).length, 1);
  assert.equal((await draftsOnPage(db, "/")).length, 1, "교회소개 초안이 홈에 보이지 않는다");
  assert.equal((await draftsOnPage(db, "/worship")).length, 0);
  assert.equal(await discardDrafts(db, "/"), 1);
  assert.equal((await draftsOnPage(db, "/about")).length, 1, "홈에서 버려도 교회소개 초안은 그대로");
  assert.equal(await discardDrafts(db, "/about"), 1);
  assert.ok((await saveDraft(db, "list:worship", [{ name: "주일예배" }], 0, "u1")).ok);
  assert.equal((await draftsOnPage(db, "/")).length, 0, "예배 시간은 홈에서 편집하지 않는다");
  assert.equal((await draftsOnPage(db, "/worship")).length, 1);
});
