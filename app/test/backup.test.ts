import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { collectBackup, EXCLUDED_TABLES, INCLUDED_TABLES } from "../src/lib/backup";
import { buildArchive, planParts } from "../src/lib/backup-archive";
import { zipParts } from "../src/lib/zip";
import { memoryDb, seedChurch } from "./helpers-db";

const enc = new TextEncoder();
const zipFile = (parts: Uint8Array[]) => { const f = join(mkdtempSync(join(tmpdir(), "zip-")), "a.zip"); writeFileSync(f, Buffer.concat(parts)); return f; };

test("모든 표는 담을지 뺄지 정해져 있다", async () => {
  const { query } = memoryDb();
  const tables = (await query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")).map((r) => String(r.name)).sort();
  assert.deepEqual([...INCLUDED_TABLES, ...EXCLUDED_TABLES].sort(), tables);
});

test("비밀 정보·초안·삭제 항목은 빠지고 임시저장 글은 담는다", async () => {
  const { db, query } = memoryDb(); seedChurch(db);
  const out = await collectBackup(query);
  assert.doesNotMatch(JSON.stringify(out), /SECRET/);
  assert.deepEqual(Object.keys(out.tables).sort(), [...INCLUDED_TABLES].sort());
  assert.deepEqual(out.tables.posts.map((p) => p.id).sort(), ["p1", "p2"]);
  assert.deepEqual(out.tables.list_items.map((p) => p.id), ["l1"]);
  assert.deepEqual(out.tables.media.map((m) => m.id).sort(), ["m1", "m2"]);
  assert.equal(out.tables.post_media.length, 2);
  assert.deepEqual(out.siteKeys.sort(), ["site/aaa.webp", "site/bbb.webp"]);
  assert.deepEqual(out.years.map((y) => [y.year, y.bytes, y.files.map((f) => f.key)]), [["2026", 100, ["posts/one.webp", "posts/t-one.webp"]], ["2025", 200, ["posts/two.webp"]]]);
  assert.deepEqual(out.counts, { posts: 2, siteImages: 2 });
});

test("글이 없는 새 교회", async () => {
  const out = await collectBackup(memoryDb().query);
  assert.deepEqual([out.years, out.siteKeys, out.counts], [[], [], { posts: 0, siteImages: 0 }]);
});

test("ZIP은 시스템 unzip이 읽는다", () => {
  const f = zipFile(zipParts([{ name: "data.json", data: enc.encode('{"가":1}') }, { name: "media/posts/a.webp", data: new Uint8Array([0, 1, 2, 255]) }, { name: "empty", data: new Uint8Array() }]));
  execFileSync("unzip", ["-tq", f]);
  assert.equal(execFileSync("unzip", ["-p", f, "data.json"], { encoding: "utf8" }), '{"가":1}');
  assert.deepEqual([...execFileSync("unzip", ["-p", f, "media/posts/a.webp"])], [0, 1, 2, 255]);
});

test("크기 상한으로 나누기: 큰 파일 하나는 혼자", () => {
  const n = (parts: { bytes: number }[][]) => parts.map((p) => p.map((x) => x.bytes));
  assert.deepEqual(n(planParts([{ bytes: 4 }, { bytes: 4 }, { bytes: 4 }, { bytes: 20 }, { bytes: 1 }], 10)), [[4, 4], [4], [20], [1]]);
  assert.deepEqual(planParts([], 10), []);
});

test("없는 사진은 목록에 남기고 계속, 잠깐 실패는 다시 시도", async () => {
  let flaky = 0;
  const { parts, missing } = await buildArchive({
    manifest: { kind: "base" }, data: { x: 1 }, keys: ["site/ok.webp", "site/gone.webp", "site/flaky.webp"],
    fetchFile: async (k) => { if (k === "site/gone.webp") return null; if (k === "site/flaky.webp" && ++flaky < 3) throw new Error("net"); return enc.encode(k); },
  });
  assert.deepEqual(missing, ["site/gone.webp"]);
  const manifest = JSON.parse(execFileSync("unzip", ["-p", zipFile(parts), "manifest.json"], { encoding: "utf8" }));
  assert.deepEqual(manifest, { kind: "base", files: ["site/ok.webp", "site/flaky.webp"], missing: ["site/gone.webp"] });
});

test("세 번 실패하면 파일을 만들지 않는다", async () => {
  let n = 0;
  await assert.rejects(buildArchive({ manifest: {}, keys: ["site/a.webp"], fetchFile: async () => { n++; throw new Error("net"); } }), /site\/a\.webp/);
  assert.equal(n, 3);
});
