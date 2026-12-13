import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL, fileURLToPath } from "node:url";
import { tmp, write } from "./helpers-git";

const lib = pathToFileURL(fileURLToPath(new URL("../scripts/lib/cf.mjs", import.meta.url))).href;

function load(exported: Record<string, string>) {
  const dir = tmp();
  write(dir, "church.config.json", '{ "id": "hope" }');
  write(dir, "hope.env", "CLOUDFLARE_API_TOKEN=file-token-aaa\nCLOUDFLARE_ACCOUNT_ID=file-account-bbb\n");
  const env: NodeJS.ProcessEnv = { ...process.env, CHURCH_ENV: join(dir, "hope.env") };
  delete env.CLOUDFLARE_API_TOKEN; delete env.CLOUDFLARE_ACCOUNT_ID;
  return spawnSync(process.execPath, ["--input-type=module", "-e", `const m = await import(${JSON.stringify(lib)}); const c = m.loadChurch(${JSON.stringify(join(dir, "church.config.json"))}); console.log(c.ACCOUNT)`], { env: { ...env, ...exported }, encoding: "utf8" });
}

test("환경변수가 없으면 교회의 토큰 파일을 쓴다", () => {
  const r = load({});
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), "file-account-bbb");
});

test("셸에 남은 다른 교회의 계정·토큰이 있으면 멈추고 값은 출력하지 않는다", () => {
  for (const exported of [{ CLOUDFLARE_ACCOUNT_ID: "other-account-zzz" }, { CLOUDFLARE_API_TOKEN: "other-token-yyy" }] as Record<string, string>[]) {
    const r = load(exported);
    assert.equal(r.status, 2, r.stdout);
    assert.match(r.stderr, /unset CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID/);
    assert.doesNotMatch(r.stderr, /other-(account|token)|file-(account|token)/);
  }
});
