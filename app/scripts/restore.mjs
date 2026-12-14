#!/usr/bin/env node
// 백업 ZIP 으로 사이트 내용을 되돌린다. PIN과 알림 구독은 건드리지 않는다.
// 사용: pnpm restore <zip…> [--replace]
import { readFileSync } from "node:fs";
import { CONFIG_PATH, describeTarget, loadEnv } from "./lib/env.mjs";
import { loadBackup, resultLine, withRetry } from "./lib/restore.mjs";

loadEnv();
const args = process.argv.slice(2);
const replace = args.includes("--replace");
const zips = args.filter((a) => !a.startsWith("--"));
const fail = (m) => { console.error(`❌ ${m}`); process.exit(1); };
if (!zips.length) fail("사용: pnpm restore <backup zip…> [--replace]");
const unknownFlag = args.find((a) => a.startsWith("--") && a !== "--replace");
if (unknownFlag) fail(`모르는 옵션: ${unknownFlag}`);

let backup;
try { backup = loadBackup(zips, JSON.parse(readFileSync(CONFIG_PATH, "utf8")).id); } catch (e) { fail(e.message); }

const { getDb, getMedia } = await import("../src/db/client.ts");
const { C } = await import("../src/db/schema.ts");
const { restoreTables } = await import("../src/lib/restore.ts");
const TYPES = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", mp4: "video/mp4" };

const db = await getDb(), media = await getMedia();
console.log(`복원 대상: ${describeTarget()}`);
let uploading = false;
try {
  const existing = (await db.count(C.posts)) + (await db.count(C.settings)) + (await db.count(C.lists));
  if (existing > 0 && !replace) throw new Error(`사이트에 이미 내용이 ${existing}건 있어 멈췄습니다. 백업 내용으로 바꾸려면 --replace 를 붙이세요(먼저 pnpm 앱의 백업 화면에서 현재 내용을 내려받아 두세요).`);
  if (backup.missing.length) console.log(`⚠️ 받은 파일에 없는 사진 ${backup.missing.length}개(연도 파일이 빠졌는지 확인): ${backup.missing.slice(0, 5).join(", ")}${backup.missing.length > 5 ? " …" : ""}`);
  let n = 0;
  uploading = true;
  for (const [key, data] of backup.media) {
    await withRetry(() => media.put(key, data, TYPES[key.split(".").pop()] ?? "application/octet-stream"));
    if (++n % 10 === 0 || n === backup.media.size) console.log(`사진 ${n}/${backup.media.size}`);
  }
  const r = await restoreTables(db, backup.tables, { replace });
  console.log(resultLine(r.posts, n, backup.missing));
} catch (e) {
  console.error(`❌ ${e.message}${uploading ? "\n올리다 멈춘 경우 같은 명령을 다시 실행하세요(사진은 처음부터 다시 올립니다)." : ""}`);
  process.exitCode = 1;
}
process.exit(process.exitCode ?? 0);
