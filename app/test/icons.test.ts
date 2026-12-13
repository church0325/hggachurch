import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { iconBytes, iconKey, iconKeysOf, iconLayout, iconVersion, pngSize } from "../src/lib/icons";
import { makeIconPng } from "../src/lib/png";
import { sweepOrphans } from "../src/content/sweep";
import { collectBackup } from "../src/lib/backup";
import { getDef } from "../src/content/registry";
import { memoryDb } from "./helpers-db";

const LOGO = "/media/site/0123456789abcdef.webp";

test("아이콘 이름은 로고 이름에서 정해지고, 올린 로고가 아니면 없다", () => {
  assert.equal(iconKey(LOGO, 32), "site/0123456789abcdef.icon32.png");
  assert.deepEqual(iconKeysOf("site/0123456789abcdef.webp").length, 4);
  for (const bad of [undefined, "", "/logo.png", "/media/posts/a.webp", "/media/site/../x.webp", "/media/site/a.icon32.png"]) assert.equal(iconKey(bad, 32), null, String(bad));
  assert.equal(iconVersion(LOGO), "01234567");
  assert.equal(iconVersion(undefined), "0");
});

test("놓는 자리: 탭은 투명 바탕에 꽉 차게, 설치 아이콘은 흰 바탕 가운데 70%, 가로로 긴 로고는 만들지 않는다", () => {
  assert.deepEqual(iconLayout(32, 100, 100), { x: 0, y: 0, width: 32, height: 32, background: null });
  assert.deepEqual(iconLayout(32, 50, 100), { x: 8, y: 0, width: 16, height: 32, background: null });
  const l = iconLayout(512, 200, 100 * 2)!;
  assert.equal(l.background, "#ffffff");
  assert.ok(Math.abs(l.width - 358.4) < 0.01 && Math.abs(l.x - 76.8) < 0.01);
  assert.ok(iconLayout(180, 150, 100), "1.5배까지는 만든다");
  assert.equal(iconLayout(180, 151, 100), null);
});

test("아이콘 응답: 로고 아이콘이 있으면 그것, 없으면 십자가", async () => {
  const png = await makeIconPng(32, "#000000", "#ffffff");
  assert.deepEqual(pngSize(png), { w: 32, h: 32 });
  assert.equal(pngSize(new Uint8Array([1, 2, 3])), null);
  const mine = new Uint8Array([9, 9, 9]);
  const bucket = { get: async (k: string) => (k === iconKey(LOGO, 32) ? { arrayBuffer: async () => mine.buffer } : null) };
  assert.deepEqual(await iconBytes(32, LOGO, bucket, "#123456"), mine);
  for (const logo of [undefined, "/media/site/other.webp"]) assert.deepEqual(pngSize(await iconBytes(192, logo, bucket, "#123456")), { w: 192, h: 192 });
});

test("안 쓰는 사진 정리는 쓰는 로고의 아이콘을 남긴다", async () => {
  const keys = ["site/aaa.webp", "site/aaa.icon32.png", "site/aaa.icon512.png", "site/old.webp", "site/old.icon32.png"];
  const deleted: string[] = [];
  const bucket = { list: async () => ({ objects: keys.map((key) => ({ key, uploaded: new Date(0) })), truncated: false }), delete: async (k: string[]) => void deleted.push(...k) };
  const rows = [[{ v: { logo: "/media/site/aaa.webp" } }], [], [], []];
  const db = { select: () => ({ from: async () => rows.shift() }) };
  await sweepOrphans(db as never, bucket as never);
  assert.deepEqual(deleted.sort(), ["site/old.icon32.png", "site/old.webp"]);
});

test("백업 기본 자료에 로고 아이콘(있는 것만)이 담기고, 화면의 사진 수는 늘지 않는다", async () => {
  const { db, query } = memoryDb();
  db.exec(`INSERT INTO site_settings (key, value) VALUES ('site', '{"name":"새교회","logo":"/media/site/aaa.webp"}')`);
  const out = await collectBackup(query, async (k) => k === "site/aaa.icon32.png");
  assert.deepEqual(out.siteKeys.sort(), ["site/aaa.icon32.png", "site/aaa.webp"]);
  assert.equal(out.counts.siteImages, 1);
});

test("로고 칸이 아이콘을 만들도록 표시되고, 서비스 워커는 아이콘을 저장해 두지 않는다", () => {
  const logo = getDef("setting:site")!.fields.find((f) => f.name === "logo")!;
  assert.equal(logo.type === "image" && logo.icons, true);
  const sw = readFileSync(new URL("../app/sw.js/route.ts", import.meta.url), "utf8");
  assert.doesNotMatch(sw, /startsWith\("\/icons\/"\)/);
  assert.match(sw, /church-v2/);
});
