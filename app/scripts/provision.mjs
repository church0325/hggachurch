#!/usr/bin/env node
// 교회 1곳의 Cloudflare 리소스(D1, R2 2개)를 만들고 마이그레이션을 적용한다. 여러 번 실행해도 안전(이미 있으면 건너뜀).
// 사용: pnpm provision <church.config.json> [--seed <seed.json>]
// --seed는 DB에 관리자 계정이 아직 없을 때(처음 한 번)만 적용한다. 편집된 내용을 덮어쓰지 않기 위해서다.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";
import path from "node:path";
import { appDir, loadChurch, makeTools } from "./lib/cf.mjs";
import { assertReady } from "./lib/guard.mjs";

const args = process.argv.slice(2);
const cfgPath = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--seed");
const seedPath = args.includes("--seed") ? args[args.indexOf("--seed") + 1] : null;
if (cfgPath) assertReady({ templateRoot: path.dirname(appDir), configPath: cfgPath, seedPaths: seedPath ? [seedPath] : [] });
const ctx = loadChurch(cfgPath);
const { church, ACCOUNT, names } = ctx;
const t = makeTools(ctx);

try {
  // 설치가 맨 앞: `pnpm provision`으로 실행하면 pnpm의 자동 설치가 꺼져, 갓 받은 폴더에서는 wrangler가 없다
  await t.step("0. 의존성 설치(잠금 파일 그대로)", async () => { t.run("pnpm", ["install", "--frozen-lockfile"]); return "ok"; });
  await t.step("1. 토큰·계정 확인", async () => `토큰 상태=${(await t.api(`/accounts/${ACCOUNT}/tokens/verify`)).status}`);
  await t.step("2. workers.dev 서브도메인 확인", async () => { const r = await t.api(`/accounts/${ACCOUNT}/workers/subdomain`); if (!r.subdomain) throw new Error("서브도메인 미등록(대시보드 Workers에서 등록)"); return r.subdomain; });
  await t.step("3. R2 사용 가능 확인", async () => `기존 버킷 ${(await t.bucketNames()).length}개`);
  const dbId = await t.step("4. D1 생성(아시아 태평양)", async () => {
    if (!(await t.findDb())) t.wr(["d1", "create", names.db, "--location", "apac"]);
    const id = await t.findDb(); if (!id) throw new Error("D1 생성 확인 실패"); return id;
  });
  await t.step("5. R2 버킷 생성(media, cache)", async () => {
    const have = await t.bucketNames();
    for (const b of [names.media, names.cache]) if (!have.includes(b)) t.wr(["r2", "bucket", "create", b]);
    const after = await t.bucketNames(); if (![names.media, names.cache].every((b) => after.includes(b))) throw new Error("버킷 생성 확인 실패"); return "2개";
  });
  await t.step("6. 교회 설정 검증·적용, wrangler.jsonc 생성", async () => {
    const r = spawnSync("node", ["scripts/use-church.mjs", path.resolve(cfgPath)], { cwd: appDir, encoding: "utf8" });
    if (r.status !== 0) throw new Error(r.stderr || r.stdout);
    t.writeWrangler(church, dbId); return "ok";
  });
  await t.step("7. D1 마이그레이션 적용", async () => { const o = t.wr(["d1", "migrations", "apply", "DB", "--remote"]); return /applied|No migrations to apply|✅/i.test(o) ? "적용" : o.slice(-120); });
  if (seedPath) await t.step("8. 시드 적용(처음 한 번만)", async () => {
    const o = JSON.parse(t.wr(["d1", "execute", "DB", "--remote", "--json", "--command", "SELECT count(*) AS n FROM users"]));
    if (o[0].results[0].n > 0) return "이미 데이터가 있어 건너뜀";
    const r = spawnSync("node", ["scripts/seed.mjs", path.resolve(seedPath), "--remote"], { cwd: appDir, env: { ...process.env, CI: "1" }, encoding: "utf8" });
    if (r.status !== 0) throw new Error(r.stderr || r.stdout); return "적용";
  });
} catch { /* 단계별 로그에 이미 출력 */ }
t.dropWrangler();
t.finish("provision");
