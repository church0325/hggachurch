// provision / deploy / teardown 공용 도구. 토큰은 화면·로그에 출력하지 않는다.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const appDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export function loadChurch(configPath) {
  if (!configPath) { console.error("설정 파일 경로가 필요합니다. 예: pnpm provision ../seeds/_example/church.config.json"); process.exit(2); }
  const church = JSON.parse(readFileSync(path.resolve(configPath), "utf8"));
  // 환경변수 파일: CHURCH_ENV 또는 ~/.config/church/<id>.env (KEY=VALUE 줄)
  const envFile = process.env.CHURCH_ENV ?? path.join(homedir(), ".config/church", `${church.id}.env`);
  if (existsSync(envFile)) {
    for (const line of readFileSync(envFile, "utf8").split("\n")) {
      const m = line.match(/^\s*([A-Z_]+)=(.*)\s*$/);
      if (!m) continue;
      // 셸에 남은 다른 교회의 계정·토큰이 파일을 이기면 남의 계정에 만들거나 지우게 된다
      if (m[1].startsWith("CLOUDFLARE_") && process.env[m[1]] && process.env[m[1]] !== m[2].trim()) {
        console.error(`❌ 셸의 ${m[1]} 값이 ${envFile}과 다릅니다. 다른 교회의 값일 수 있습니다. 'unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID' 후 다시 실행하세요.`);
        process.exit(2);
      }
      if (!(m[1] in process.env)) process.env[m[1]] = m[2].trim();
    }
  }
  const { CLOUDFLARE_API_TOKEN: TOKEN, CLOUDFLARE_ACCOUNT_ID: ACCOUNT } = process.env;
  if (!TOKEN || !ACCOUNT) { console.error(`CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID 가 필요합니다 (${envFile} 또는 환경변수)`); process.exit(2); }
  const id = church.id;
  return { church, TOKEN, ACCOUNT, names: { db: `church-${id}-db`, media: `church-${id}-media`, cache: `church-${id}-cache`, worker: `church-${id}` } };
}

export function makeTools({ TOKEN, ACCOUNT, names }) {
  const log = [];
  const t0 = Date.now();
  const step = async (name, fn) => {
    const s = Date.now();
    const sec = () => ((Date.now() - s) / 1000).toFixed(1);
    try { const out = await fn(); log.push({ name, ok: true, sec: sec(), note: out ?? "" }); console.log(`✅ ${name} (${sec()}초) ${out ?? ""}`); return out; }
    catch (e) { log.push({ name, ok: false, sec: sec(), note: String(e.message).slice(0, 300) }); console.log(`❌ ${name}: ${String(e.message).slice(0, 500)}`); throw e; }
  };
  const api = async (p, init = {}) => {
    const r = await fetch(`https://api.cloudflare.com/client/v4${p}`, { ...init, headers: { Authorization: `Bearer ${TOKEN}`, "content-type": "application/json", ...(init.headers ?? {}) } });
    const j = await r.json().catch(() => ({}));
    if (!j.success) throw new Error(`API ${p} → ${r.status} ${JSON.stringify(j.errors ?? j).slice(0, 200)}`);
    return j.result;
  };
  const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: appDir, env: { ...process.env, CI: "1", NO_COLOR: "1" }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26, ...opts });
  const wr = (args, opts) => run("pnpm", ["exec", "wrangler", ...args], opts);
  const findDb = async () => (await api(`/accounts/${ACCOUNT}/d1/database?name=${names.db}`)).find((d) => d.name === names.db)?.uuid;
  const bucketNames = async () => ((await api(`/accounts/${ACCOUNT}/r2/buckets`)).buckets ?? []).map((b) => b.name);
  const workerUrl = async () => `https://${names.worker}.${(await api(`/accounts/${ACCOUNT}/workers/subdomain`)).subdomain}.workers.dev`;
  const writeWrangler = (church, dbId) => {
    const tpl = readFileSync(path.join(appDir, "wrangler.template.jsonc"), "utf8").replaceAll("{{ID}}", church.id).replaceAll("{{DB_ID}}", dbId);
    writeFileSync(path.join(appDir, "wrangler.jsonc"), tpl);
  };
  /** 배포용 wrangler.jsonc는 진짜 D1 id를 담고 있으므로, 끝나면 지워 로컬 개발이 가짜 id로 돌아가게 한다 */
  const dropWrangler = () => rmSync(path.join(appDir, "wrangler.jsonc"), { force: true });
  const finish = (label) => {
    console.log(`\n총 ${((Date.now() - t0) / 1000).toFixed(0)}초`);
    writeFileSync(path.join(appDir, `.last-${label}.json`), JSON.stringify(log, null, 2));
    process.exit(log.some((l) => !l.ok) ? 1 : 0);
  };
  return { step, api, run, wr, findDb, bucketNames, workerUrl, writeWrangler, dropWrangler, finish };
}
