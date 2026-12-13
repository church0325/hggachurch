import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, existsSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { initRepo, tmp, write } from "./helpers-git";

// pnpm 안에서 실행하면 자동 설치가 꺼진다. 갓 받은 폴더에서는 설치가 wrangler 호출보다 먼저여야 한다.
test("provision은 wrangler를 부르기 전에 의존성을 설치한다", () => {
  const dir = tmp(), app = join(dir, "app"), calls = join(dir, "calls.log");
  initRepo(dir);
  for (const n of ["scripts", "src", "wrangler.template.jsonc"]) cpSync(new URL(`../${n}`, import.meta.url), join(app, n), { recursive: true });
  write(dir, "church.config.json", readFileSync(new URL("../../seeds/_example/church.config.json", import.meta.url), "utf8"));
  write(dir, "bin/pnpm", `#!/bin/sh\necho "$@" >> "${calls}"\n`);
  chmodSync(join(dir, "bin/pnpm"), 0o755);
  // Cloudflare API는 부르지 않는다
  write(dir, "stub.mjs", `globalThis.fetch = async (u) => new Response(JSON.stringify({ success: true, result: String(u).includes("/r2/") ? { buckets: [] } : String(u).includes("/d1/") ? [] : { status: "active", subdomain: "x" } }));`);

  const r = spawnSync(process.execPath, ["--import", pathToFileURL(join(dir, "stub.mjs")).href, join(app, "scripts/provision.mjs"), join(dir, "church.config.json")], {
    cwd: dir, encoding: "utf8",
    env: { ...process.env, PATH: `${join(dir, "bin")}${delimiter}${process.env.PATH}`, CHURCH_ENV: join(dir, "none.env"), CLOUDFLARE_API_TOKEN: "t", CLOUDFLARE_ACCOUNT_ID: "a" },
  });
  assert.ok(existsSync(calls), r.stdout + r.stderr);
  const log = readFileSync(calls, "utf8").split("\n").filter(Boolean);
  assert.equal(log[0], "install --frozen-lockfile", log.join("\n"));
});
