import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { loadBackup, resultLine, withRetry } from "../scripts/lib/restore.mjs";
import { collectBackup } from "../src/lib/backup";
import { buildArchive } from "../src/lib/backup-archive";
import { restoreTables } from "../src/lib/restore";
import { C } from "../src/db/schema";
import { zipParts } from "../src/lib/zip";
import { memoryStore, seedChurch, tmp } from "./helpers-store";

const enc = new TextEncoder();
const put = (dir: string, name: string, parts: Uint8Array[]) => { const f = join(dir, name); writeFileSync(f, Buffer.concat(parts)); return f; };
const fetchFile = async (k: string) => enc.encode(`bytes of ${k}`);

async function makeBackup() {
  const src = memoryStore(); await seedChurch(src);
  const out = await collectBackup(src), dir = tmp();
  const base = await buildArchive({ manifest: { format: 2, church: "hope", kind: "base" }, data: { tables: out.tables }, keys: out.siteKeys, fetchFile });
  const years = await Promise.all(out.years.map(async (y) => put(dir, `photos-${y.year}.zip`, (await buildArchive({ manifest: { format: 2, church: "hope", kind: "photos", year: y.year }, keys: y.files.map((f) => f.key), fetchFile })).parts)));
  return { out, dir, base: put(dir, "base.zip", base.parts), years };
}

test("내려받은 파일을 읽어 빈 저장소에 넣으면 담은 내용이 원본과 같다", async () => {
  const { out, base, years } = await makeBackup();
  const b = loadBackup([...years, base], "hope");
  assert.deepEqual(b.missing, []);
  assert.deepEqual([...b.media.keys()].sort(), ["posts/one.webp", "posts/t-one.webp", "posts/two.webp", "site/aaa.webp", "site/bbb.webp"]);
  assert.equal(b.media.get("posts/one.webp")!.toString(), "bytes of posts/one.webp");
  const dst = memoryStore();
  await restoreTables(dst, b.tables, { replace: false });
  assert.deepEqual((await collectBackup(dst)).tables, out.tables);
  assert.deepEqual((await dst.get(C.boardMeta, "news"))?.years, { "2026": 1 }, "연도 집계도 다시 만든다");
});

test("replace는 담는 컬렉션만 바꾸고 PIN·구독은 남긴다", async () => {
  const { out, base } = await makeBackup();
  const dst = memoryStore(); await seedChurch(dst);
  await dst.merge(C.posts, "p1", { title: "바뀐 제목" }); await dst.set(C.settings, "extra", { value: 1 });
  await restoreTables(dst, loadBackup([base], "hope").tables, { replace: true });
  assert.deepEqual((await collectBackup(dst)).tables, out.tables);
  assert.equal((await dst.get(C.users, "admin-1"))?.pinHash, "SECRET-PINHASH");
  assert.equal(await dst.count(C.pushSubscriptions), 1);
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
  const f = put(dir, "nested.zip", (await buildArchive({ manifest: { format: 2, church: "hope", kind: "photos" }, keys: [key], fetchFile })).parts);
  assert.ok(loadBackup([base, f], "hope").media.has(key));
});

test("정해진 자리 밖의 이름이 든 ZIP은 거절", async () => {
  const { base, dir } = await makeBackup();
  for (const name of ["media/../evil", "media/other/a.webp", "media/site/../../x", "media/posts/a/../b", "media/posts/.hidden", "media/posts//a", "/etc/passwd"]) {
    const bad = put(dir, "bad.zip", zipParts([{ name: "manifest.json", data: enc.encode(JSON.stringify({ format: 2, church: "hope", kind: "photos" })) }, { name, data: enc.encode("x") }]));
    assert.throws(() => loadBackup([base, bad], "hope"), /bad\.zip/, name);
  }
});

test("모르는 컬렉션·잘못된 문서 id는 되돌려 넣지 않는다", async () => {
  await assert.rejects(restoreTables(memoryStore(), { users: [{ id: "x" }] } as never, { replace: false }), /users/);
  await assert.rejects(restoreTables(memoryStore(), { posts: [{ id: "a/b" }] }, { replace: false }), /id/);
  await assert.rejects(restoreTables(memoryStore(), { posts: [{ title: "x" }] }, { replace: false }), /id/);
});

test("옛 형식(format 1) 백업은 거절한다", async () => {
  const { dir } = await makeBackup();
  const old = put(dir, "old.zip", (await buildArchive({ manifest: { format: 1, church: "hope", kind: "base" }, data: { tables: {} }, keys: [], fetchFile })).parts);
  assert.throws(() => loadBackup([old], "hope"), /지원하지 않는 백업 형식/);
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

test("업로드는 잠깐의 실패를 다시 시도한다", async () => {
  let n = 0;
  assert.equal(await withRetry(async () => { if (++n < 3) throw new Error("net"); return "ok"; }, 0), "ok");
  n = 0;
  await assert.rejects(withRetry(async () => { n++; throw new Error("net"); }, 0), /net/);
  assert.equal(n, 3);
});

test("사진이 빠진 복원은 마지막 줄이 성공처럼 보이지 않는다", () => {
  assert.match(resultLine(3, 5, []), /^✅ 복원 완료: 글 3건, 사진 5개$/);
  const out = resultLine(3, 5, ["posts/a.webp", "site/b.webp"]);
  assert.match(out, /^⚠️.*사진 2개가 빠진/);
  assert.doesNotMatch(out, /✅/);
});
