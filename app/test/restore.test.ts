import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { loadBackup, restoreSql, restoreStatements, resultLine, withRetry } from "../scripts/lib/restore.mjs";
import { collectBackup } from "../src/lib/backup";
import { buildArchive } from "../src/lib/backup-archive";
import { zipParts } from "../src/lib/zip";
import { tmp } from "./helpers-git";
import { memoryDb, seedChurch } from "./helpers-db";

const enc = new TextEncoder();
const put = (dir: string, name: string, parts: Uint8Array[]) => { const f = join(dir, name); writeFileSync(f, Buffer.concat(parts)); return f; };
const fetchFile = async (k: string) => enc.encode(`bytes of ${k}`);

async function makeBackup() {
  const src = memoryDb(); seedChurch(src.db);
  const out = await collectBackup(src.query), dir = tmp();
  const base = await buildArchive({ manifest: { format: 1, church: "hope", kind: "base" }, data: { tables: out.tables }, keys: out.siteKeys, fetchFile });
  const years = await Promise.all(out.years.map(async (y) => put(dir, `photos-${y.year}.zip`, (await buildArchive({ manifest: { format: 1, church: "hope", kind: "photos", year: y.year }, keys: y.files.map((f) => f.key), fetchFile })).parts)));
  return { out, dir, base: put(dir, "base.zip", base.parts), years };
}

test("내려받은 파일을 읽어 빈 DB에 넣으면 담은 표가 원본과 같다", async () => {
  const { out, base, years } = await makeBackup();
  const b = loadBackup([...years, base], "hope");
  assert.deepEqual(b.missing, []);
  assert.deepEqual([...b.media.keys()].sort(), ["posts/one.webp", "posts/t-one.webp", "posts/two.webp", "site/aaa.webp", "site/bbb.webp"]);
  assert.equal(b.media.get("posts/one.webp")!.toString(), "bytes of posts/one.webp");
  const dst = memoryDb();
  dst.db.exec(restoreSql(b.tables, { replace: false }));
  assert.deepEqual((await collectBackup(dst.query)).tables, out.tables);
});

test("replace는 담는 표만 바꾸고 PIN·구독은 남긴다", async () => {
  const { out, base } = await makeBackup();
  const dst = memoryDb(); seedChurch(dst.db);
  dst.db.exec("UPDATE posts SET title='바뀐 제목'; INSERT INTO site_settings (key, value) VALUES ('extra', '1')");
  dst.db.exec(restoreSql(loadBackup([base], "hope").tables, { replace: true }));
  assert.deepEqual((await collectBackup(dst.query)).tables, out.tables);
  assert.equal((await dst.query("SELECT pin_hash FROM users"))[0].pin_hash, "SECRET-PINHASH");
  assert.equal((await dst.query("SELECT count(*) n FROM push_subscriptions"))[0].n, 1);
});

test("연도 파일이 빠지면 어떤 사진이 비는지 알려 준다", async () => {
  const { base } = await makeBackup();
  assert.deepEqual(loadBackup([base], "hope").missing.sort(), ["posts/one.webp", "posts/t-one.webp", "posts/two.webp"]);
});

test("거절: 다른 교회, 기본 파일 없음·두 개, ZIP 아님, 깨진 파일", async () => {
  const { base, years, dir } = await makeBackup();
  assert.throws(() => loadBackup([base], "other"), /hope/);
  assert.throws(() => loadBackup(years, "hope"), /기본/);
  assert.throws(() => loadBackup([base, base], "hope"), /기본/);
  assert.throws(() => loadBackup([put(dir, "note.zip", [enc.encode("hello")])], "hope"), /note\.zip/);
  const cut = put(dir, "cut.zip", [Buffer.from(zipParts([{ name: "manifest.json", data: enc.encode("{}") }])[0])]);
  assert.throws(() => loadBackup([cut], "hope"), /cut\.zip/);
});

test("하위 폴더가 있는 사진 키(시드·옛 자료)도 복원한다", async () => {
  const { base, dir } = await makeBackup();
  const key = "posts/bulletin/2026-11-22/bulletin2-p1.thumb.webp";
  const f = put(dir, "nested.zip", (await buildArchive({ manifest: { format: 1, church: "hope", kind: "photos" }, keys: [key], fetchFile })).parts);
  assert.ok(loadBackup([base, f], "hope").media.has(key));
});

test("정해진 자리 밖의 이름이 든 ZIP은 거절", async () => {
  const { base, dir } = await makeBackup();
  for (const name of ["media/../evil", "media/other/a.webp", "media/site/../../x", "media/posts/a/../b", "media/posts/.hidden", "media/posts//a", "/etc/passwd"]) {
    const bad = put(dir, "bad.zip", zipParts([{ name: "manifest.json", data: enc.encode(JSON.stringify({ format: 1, church: "hope", kind: "photos" })) }, { name, data: enc.encode("x") }]));
    assert.throws(() => loadBackup([base, bad], "hope"), /bad\.zip/, name);
  }
});

test("모르는 표·열 이름은 SQL로 만들지 않는다", () => {
  assert.throws(() => restoreSql({ users: [{ id: "x" }] }, { replace: false }), /users/);
  assert.throws(() => restoreSql({ posts: [{ "id) VALUES (1); --": "x" }] }, { replace: false }), /열/);
});

test("편집 화면이 허용하는 큰 한글 본문도 D1 문장 한도(10만 바이트) 안에서 복원한다", async () => {
  const big = JSON.stringify({ sections: Array.from({ length: 20 }, (_, i) => ({ heading: `제목 ${i} '따옴표'`, body: "가나다라마바사아자차😀\n".repeat(250) })) });
  const quotes = "'".repeat(120_000);
  const tables = {
    site_settings: [{ key: "page:big", value: big, updated_by: null, updated_at: "2026-12-03" }],
    posts: [{ id: "p9", board: "news", date: "2026-12-01", title: "큰 글", summary: big, body: quotes, status: "published" }],
  };
  const statements = restoreStatements(tables, { replace: false });
  for (const s of statements) assert.ok(Buffer.byteLength(s) < 100_000, `${Buffer.byteLength(s)}바이트`);
  const dst = memoryDb();
  dst.db.exec(statements.join("\n"));
  assert.equal((await dst.query("SELECT value FROM site_settings"))[0].value, big);
  const post = (await dst.query("SELECT summary, body FROM posts"))[0];
  assert.deepEqual([post.summary, post.body], [big, quotes]);
});

test("한 바이트라도 손상된 파일은 파일 이름과 함께 거절", async () => {
  const { base, years, dir } = await makeBackup();
  for (const [file, needle] of [[years[0], "bytes of "], [base, "교회"], [base, '{"tables"']] as const) {
    const buf = Buffer.from(readFileSync(file)), at = buf.indexOf(needle);
    assert.ok(at > 0, needle);
    buf[at] ^= 1;
    const bad = put(dir, "broken.zip", [buf]);
    assert.throws(() => loadBackup(file === base ? [bad] : [base, bad], "hope"), /broken\.zip/);
  }
  assert.throws(() => loadBackup([join(dir, "nothing.zip")], "hope"), /nothing\.zip/);
  const nul = put(dir, "null.zip", zipParts([{ name: "manifest.json", data: enc.encode("null") }]));
  assert.throws(() => loadBackup([nul], "hope"), /null\.zip/);
});

test("업로드는 잠깐의 실패를 다시 시도한다", () => {
  let n = 0;
  assert.equal(withRetry(() => { if (++n < 3) throw new Error("net"); return "ok"; }, 0), "ok");
  n = 0;
  assert.throws(() => withRetry(() => { n++; throw new Error("net"); }, 0), /net/);
  assert.equal(n, 3);
});

test("사진이 빠진 복원은 마지막 줄이 성공처럼 보이지 않는다", () => {
  assert.match(resultLine(3, 5, []), /^✅ 복원 완료: 글 3건, 사진 5개$/);
  const out = resultLine(3, 5, ["posts/a.webp", "site/b.webp"]);
  assert.match(out, /^⚠️.*사진 2개가 빠진/);
  assert.doesNotMatch(out, /✅/);
});
