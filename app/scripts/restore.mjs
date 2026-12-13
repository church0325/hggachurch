#!/usr/bin/env node
// 백업 ZIP으로 사이트 내용을 되돌린다. PIN과 알림 구독은 건드리지 않는다.
// 사용: node scripts/restore.mjs <church.config.json> <zip…> [--replace] [--local]
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { appDir, loadChurch, makeTools } from "./lib/cf.mjs";
import { assertReady } from "./lib/guard.mjs";
import { loadBackup, restoreSql, resultLine, withRetry } from "./lib/restore.mjs";

const args = process.argv.slice(2);
const replace = args.includes("--replace"), local = args.includes("--local");
const [cfgPath, ...zips] = args.filter((a) => !a.startsWith("--"));
const fail = (m) => { console.error(`❌ ${m}`); process.exit(1); };
if (!cfgPath || !zips.length) fail("사용: pnpm restore <backup zip…> [--replace] [--local]");
const unknownFlag = args.find((a) => a.startsWith("--") && !["--replace", "--local"].includes(a));
if (unknownFlag) fail(`모르는 옵션: ${unknownFlag}`);
if (!local) assertReady({ templateRoot: path.dirname(appDir), configPath: cfgPath });

const ctx = local ? null : loadChurch(cfgPath);
let backup, churchId;
try {
  churchId = ctx?.church.id ?? JSON.parse(readFileSync(cfgPath, "utf8")).id;
  backup = loadBackup(zips, churchId);
} catch (e) { fail(e.message); }

const target = local ? "--local" : "--remote";
const bucket = `church-${churchId}-media`;
const run = (cmd, a) => {
  const r = spawnSync(cmd, a, { cwd: appDir, env: { ...process.env, CI: "1", NO_COLOR: "1" }, encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`${cmd} ${a.slice(0, 4).join(" ")}: ${(r.stderr || r.stdout).slice(-400)}`);
  return r.stdout;
};
const wr = (a) => run("pnpm", ["exec", "wrangler", ...a]);
const tmp = mkdtempSync(path.join(tmpdir(), "restore-"));
let tools = null, uploading = false;
try {
  console.log("준비 중(의존성·설정)…");
  run("pnpm", ["install", "--frozen-lockfile"]);
  run("node", ["scripts/use-church.mjs", path.resolve(cfgPath)]);
  if (ctx) {
    tools = makeTools(ctx);
    const dbId = await tools.findDb();
    if (!dbId) throw new Error(`D1 '${ctx.names.db}'가 없습니다. 먼저 pnpm provision 과 pnpm deploy:church 를 실행하세요`);
    tools.writeWrangler(ctx.church, dbId);
  }
  const [{ results }] = JSON.parse(wr(["d1", "execute", "DB", target, "--json", "--command", "SELECT (SELECT count(*) FROM posts) + (SELECT count(*) FROM site_settings) + (SELECT count(*) FROM list_items) AS n"]));
  if (results[0].n > 0 && !replace) throw new Error(`사이트에 이미 내용이 ${results[0].n}건 있어 멈췄습니다. 백업 내용으로 바꾸려면 --replace 를 붙이세요(현재 내용은 먼저 파일로 내보냅니다).`);
  if (backup.missing.length) console.log(`⚠️ 받은 파일에 없는 사진 ${backup.missing.length}개(연도 파일이 빠졌는지 확인): ${backup.missing.slice(0, 5).join(", ")}${backup.missing.length > 5 ? " …" : ""}`);
  if (replace && results[0].n > 0) {
    const safety = path.resolve(path.dirname(cfgPath), `restore-safety-${new Date().toISOString().replace(/[:.]/g, "-")}.sql`);
    wr(["d1", "export", "DB", target, "--output", safety]);
    console.log(`현재 DB를 내보냈습니다: ${safety} (PIN 정보가 들어 있으니 보관에 주의)`);
  }
  let n = 0;
  uploading = true;
  for (const [key, data] of backup.media) {
    const f = path.join(tmp, "blob");
    writeFileSync(f, data);
    const type = { webp: "image/webp", png: "image/png", jpg: "image/jpeg", hwp: "application/x-hwp", hwpx: "application/vnd.hancom.hwpx", pdf: "application/pdf" }[key.split(".").pop()] ?? "application/octet-stream";
    withRetry(() => wr(["r2", "object", "put", `${bucket}/${key}`, "--file", f, "--content-type", type, target]));
    if (++n % 10 === 0 || n === backup.media.size) console.log(`사진 ${n}/${backup.media.size}`);
  }
  const sqlFile = path.join(tmp, "restore.sql");
  writeFileSync(sqlFile, restoreSql(backup.tables, { replace }));
  wr(["d1", "execute", "DB", target, "--file", sqlFile]);
  console.log(resultLine(backup.tables.posts?.length ?? 0, n, backup.missing));
} catch (e) {
  console.error(`❌ ${e.message}${uploading ? "\n올리다 멈춘 경우 같은 명령을 다시 실행하세요(사진은 처음부터 다시 올립니다)." : ""}`);
  process.exitCode = 1;
} finally {
  rmSync(tmp, { recursive: true, force: true });
  if (!local) tools?.dropWrangler();
}
