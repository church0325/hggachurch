#!/usr/bin/env node
// 교회 1곳을 빌드하고 배포한 뒤 접속을 확인한다. 비밀값(세션 키·PIN 후추)은 없을 때만 만든다
// (다시 만들면 모두 로그아웃되고 기존 PIN이 무효가 되므로 배포마다 바꾸지 않는다).
// 사용: pnpm deploy:church <church.config.json>
import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { appDir, loadChurch, makeTools } from "./lib/cf.mjs";
import { assertReady } from "./lib/guard.mjs";
import { generateVapid } from "./lib/vapid.mjs";

const cfgPath = process.argv[2];
if (cfgPath) assertReady({ templateRoot: path.dirname(appDir), configPath: cfgPath });
const ctx = loadChurch(cfgPath);
const { church, names } = ctx;
const t = makeTools(ctx);

try {
  const dbId = await t.step("1. 설정 검증·적용, 배포 설정 생성", async () => {
    const r = spawnSync("node", ["scripts/use-church.mjs", path.resolve(cfgPath)], { cwd: appDir, encoding: "utf8" });
    if (r.status !== 0) throw new Error(r.stderr || r.stdout);
    const id = await t.findDb(); if (!id) throw new Error(`D1 '${names.db}'가 없습니다. 먼저 pnpm provision 을 실행하세요`);
    t.writeWrangler(church, id); return id;
  });
  await t.step("2. 의존성 설치(잠금 파일 그대로)", async () => { t.run("pnpm", ["install", "--frozen-lockfile"]); return "ok"; });
  await t.step("3. 빌드(OpenNext)", async () => { t.run("pnpm", ["exec", "opennextjs-cloudflare", "build"]); return "ok"; });
  await t.step("4. 배포", async () => { const o = t.run("pnpm", ["exec", "opennextjs-cloudflare", "deploy"]); return o.match(/https:\/\/[^\s]+workers\.dev/)?.[0] ?? "배포됨(주소 미확인)"; });
  await t.step("5. 비밀값 확인·등록", async () => {
    const have = JSON.parse(t.wr(["secret", "list", "--format", "json"])).map((s) => s.name);
    const need = ["SESSION_SECRET", "PIN_PEPPER"].filter((n) => !have.includes(n));
    // 웹 푸시를 쓰는 교회만 VAPID 키(공개·비밀 한 쌍)를 만든다. 다시 만들면 기존 구독이 모두 무효가 되므로 없을 때만
    const wantPush = church.features?.push === true && !have.includes("VAPID_PRIVATE_KEY");
    if (!need.length && !wantPush) return "이미 등록됨(유지)";
    const dir = mkdtempSync(path.join(tmpdir(), "sec-")); const f = path.join(dir, "s.json");
    const values = Object.fromEntries(need.map((n) => [n, randomBytes(32).toString("hex")]));
    if (wantPush) { Object.assign(values, generateVapid()); need.push("VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"); }
    writeFileSync(f, JSON.stringify(values), { mode: 0o600 });
    try { t.wr(["secret", "bulk", f]); } finally { rmSync(dir, { recursive: true, force: true }); }
    return `${need.join(", ")} 새로 등록(값은 출력하지 않음)`;
  });
  await t.step("6. 접속·D1·R2·비밀값 확인", async () => {
    const url = await t.workerUrl(); let last = "";
    for (let i = 0; i < 12; i++) {
      try { last = await (await fetch(`${url}/api/health`)).text(); const j = JSON.parse(last); if (j.ok && j.church === church.id && j.d1 === "ok" && j.r2 === "ok" && j.secrets.session && j.secrets.pepper) return `${url} ${last}`; } catch {}
      await new Promise((r) => setTimeout(r, 5000));
    }
    throw new Error(`헬스체크 실패: ${last.slice(0, 160)}`);
  });
} catch { /* 단계별 로그에 이미 출력 */ }
t.dropWrangler();
t.finish("deploy");
