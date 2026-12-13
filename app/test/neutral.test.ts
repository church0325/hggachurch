import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";

/** docs/00 §8: 템플릿 코드와 예시 시드에 특정 교회 이름이 남아 있으면 안 된다 */
const BANNED = /춘천|제일교회|ccjeil/;
const SKIP = new Set(["node_modules", ".next", ".open-next", ".wrangler", ".git", "public", "migrations"]);
const TEXT = /\.(ts|tsx|json|jsonc|mjs|css|md|sql)$/;

function walk(dir: string, out: string[] = []) {
  for (const n of readdirSync(dir)) {
    if (SKIP.has(n)) continue;
    const p = join(dir, n);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out); else if (TEXT.test(n) && st.size < 2_000_000) out.push(p);
  }
  return out;
}

test("앱 코드와 예시 시드에 특정 교회 이름이 없다", () => {
  const roots = [new URL("..", import.meta.url).pathname, new URL("../../seeds", import.meta.url).pathname];
  const hits: string[] = [];
  assert.ok(walk(roots[0]).length > 30 && walk(roots[1]).length >= 4, "검사 대상 파일을 찾지 못함");
  for (const root of roots) for (const f of walk(root)) {
    if (f.endsWith("neutral.test.ts")) continue;
    if (f.includes("/seeds/church/")) continue; // 이 교회 고유 시드는 실제 이름을 쓴다(sync-template 패치)
    if (BANNED.test(readFileSync(f, "utf8"))) hits.push(relative(join(root, ".."), f));
  }
  assert.deepEqual(hits, []);
});

test("선택 기능은 설정에서만 켠다: 두 예시 교회가 서로 다르게 설정되어 있다", () => {
  const read = (p: string) => JSON.parse(readFileSync(new URL(`../../seeds/${p}/church.config.json`, import.meta.url), "utf8"));
  const a = read("_example"), b = read("_example2");
  assert.notEqual(a.name, b.name);
  assert.notEqual(a.theme.primary, b.theme.primary);
  assert.notDeepEqual(a.menus.map((m: { id: string }) => m.id), b.menus.map((m: { id: string }) => m.id));
  for (const c of [a, b]) for (const k of Object.keys(c.features)) assert.equal(typeof c.features[k], "boolean", k);
});

test("두 예시 교회 설정은 배포 스크립트의 설정 검사를 통과한다", async () => {
  const { execFileSync } = await import("node:child_process");
  const { cpSync, mkdtempSync, rmSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  // 검사 스크립트는 src/church.config.json 등을 덮어쓰므로 복사본에서 돌린다
  const app = new URL("..", import.meta.url).pathname;
  const dir = mkdtempSync(join(tmpdir(), "church-cfg-"));
  try {
    for (const n of ["scripts", "src", "wrangler.template.jsonc"]) cpSync(join(app, n), join(dir, "app", n), { recursive: true });
    for (const c of ["_example", "_example2"]) {
      execFileSync(process.execPath, [join(dir, "app/scripts/use-church.mjs"), new URL(`../../seeds/${c}/church.config.json`, import.meta.url).pathname], { cwd: join(dir, "app"), stdio: "pipe" });
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
