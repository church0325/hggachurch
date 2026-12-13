#!/usr/bin/env node
// 템플릿 저장소(업스트림)에서 단일 교회 프로젝트로 코드를 가져오거나 갱신한다.
// 사용: node sync-template.mjs [--from <템플릿 저장소 경로>] [--apply]
//   --from 생략 시 이 폴더의 부모(= church-template 저장소). --apply 없으면 계획만 출력(아무것도 쓰지 않음).
// 원칙: 업스트림 폴더 구조(app/, seeds/)를 그대로 유지해 상대 경로가 깨지지 않게 한다.
//       교회 고유 파일(seeds/church/, 생성 설정·wrangler.jsonc·.dev.vars)과 운영자 도구는 건드리지·가져오지 않는다.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const apply = args.includes("--apply");
const fi = args.indexOf("--from");
const from = resolve(fi >= 0 ? args[fi + 1] : join(here, ".."));
if (!existsSync(join(from, "app/package.json"))) { console.error(`템플릿 저장소가 아닙니다: ${from}`); process.exit(1); }

// 가져올 범위(업스트림에서 git이 추적하는 파일만)
const INCLUDE = ["app/", "seeds/", "docs/12-operations.md", "docs/13-backup-design.md", "docs/16-architecture.md"];
// 운영자(여러 교회 관리) 전용 파일 — 단일 교회 프로젝트에는 두지 않는다
const OPERATOR = [
  "app/ops/", "app/scripts/ops.mjs", "app/scripts/new-church.mjs",
  ...["backup-core", "drivers", "registry", "status", "daily", "schedule", "restore-core", "restore-dump", "new-church"].map((n) => `app/scripts/lib/${n}.mjs`),
  "app/test/ops.test.ts", "app/test/ops-restore.test.ts", "app/test/ops-schedule.test.ts", "app/test/new-church.test.ts",
];
const SKIP = ["seeds/_reference/"]; // 참고 자료(사진·영상)는 가져오지 않는다
const OWN = ["seeds/church/"];      // 이 교회 것: 덮어쓰기·삭제 금지
const hit = (f, list) => list.some((p) => (p.endsWith("/") ? f.startsWith(p) : f === p));

const git = (...a) => execFileSync("git", ["-C", from, ...a], { encoding: "utf8" });
const files = git("ls-files", "-z").split("\0").filter(Boolean)
  .filter((f) => hit(f, INCLUDE) && !hit(f, OPERATOR) && !hit(f, SKIP) && !hit(f, OWN));
let tag = "unknown";
try { tag = git("describe", "--tags", "--always").trim(); } catch {}
const commit = git("rev-parse", "HEAD").trim();
const dirty = git("status", "--porcelain", "--", "app", "seeds", "docs").trim() !== "";

const manifestPath = join(here, "UPSTREAM.json");
const prev = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : { files: [] };
const stale = prev.files.filter((f) => !files.includes(f));
const changed = files.filter((f) => f !== "app/package.json" && (!existsSync(join(here, f)) || !readFileSync(join(here, f)).equals(readFileSync(join(from, f)))));
for (const f of ["app/test/neutral.test.ts", "docs/12-operations.md"]) if (!changed.includes(f)) changed.push(f);
changed.push("app/package.json"); // 항상 다시 쓴다(운영자 스크립트 제거본)

console.log(`업스트림 ${tag} (${commit.slice(0, 7)})${dirty ? " — 커밋 안 된 변경이 있음(작업 트리 파일을 그대로 복사)" : ""}`);
console.log(`가져올 파일 ${files.length}개 중 새로 쓰거나 바뀌는 것 ${changed.length}개, 업스트림에서 사라져 지울 것 ${stale.length}개`);
for (const f of changed.slice(0, 40)) console.log(`  ~ ${f}`);
if (changed.length > 40) console.log(`  … 외 ${changed.length - 40}개`);
for (const f of stale) console.log(`  - ${f}`);
if (!apply) { console.log("\n계획만 출력했습니다. 적용하려면 --apply"); process.exit(0); }

for (const f of changed) { mkdirSync(dirname(join(here, f)), { recursive: true }); copyFileSync(join(from, f), join(here, f)); }

// 가져온 뒤 다시 적용하는 패치(업스트림이 덮어쓰므로 매번). 기준 문장이 없으면 멈춰서 알린다.
const BANNER = `> **단일 교회 프로젝트 안내**: 이 문서는 템플릿에서 가져온 것이라 여러 교회를 운영하는 절차(서브모듈·\`new-church\`·운영자 도구)가 섞여 있다.
> 이 프로젝트에서는 앱 폴더(\`app/\`)에서 \`pnpm provision ../seeds/church/church.config.json --seed ../seeds/church/seed.json\`, \`pnpm deploy:church ../seeds/church/church.config.json\`을 직접 실행하고,
> 템플릿 갱신은 \`node sync-template.mjs\`(계획) → \`--apply\`로 한다. §1.1·§1.2·§2의 서브모듈 절차와 운영자 도구(§8)는 해당 없음.
`;
const PATCHES = [
  { file: "app/test/neutral.test.ts",
    from: '    if (f.endsWith("neutral.test.ts")) continue;',
    to: '    if (f.endsWith("neutral.test.ts")) continue;\n    if (f.includes("/seeds/church/")) continue; // 이 교회 고유 시드는 실제 이름을 쓴다(sync-template 패치)' },
  { file: "docs/12-operations.md",
    from: "## 0. 전제", to: BANNER + "\n## 0. 전제" },
  { file: "docs/12-operations.md", cut: /\n## 8\. 운영자 도구[\s\S]*$/ },
  // ── new01 전용: 노회·총회는 서식 게시판 없이 바깥 주소(새 창)로만 연결. 주소는 관리자 '교회 기본 설정 → 상단 메뉴'에서 입력 ──
  { file: "app/src/lib/gov-links.ts", whole: `/** 상단 바 오른쪽의 노회·총회. 둘 다 관리자가 입력한 바깥 주소를 새 창으로 연다(서식 게시판 없음) */
export type GovUrls = { presbytery?: string; assembly?: string };
export const GOV_LINKS: { label: string; key: keyof GovUrls; fallback?: string; external: true; tip: string }[] = [
  { label: "노회", key: "presbytery", external: true, tip: "노회 사이트로 이동합니다" },
  { label: "총회", key: "assembly", fallback: "https://gapck.org", external: true, tip: "대한예수교장로회총회로 이동합니다" },
];
/** 주소가 있는 항목만(노회는 주소를 넣어야 보인다, 총회는 비우면 기본 주소) */
export const govLinks = (u: GovUrls) => GOV_LINKS.flatMap((l) => { const href = u[l.key] || l.fallback; return href ? [{ label: l.label, href, external: l.external, tip: l.tip }] : []; });
` },
  { file: "app/src/db/site.ts", from: "presbytery: m?.show_presbytery === true,",
    to: 'presbytery: false, // new01: 서식 게시판은 쓰지 않는다\n    govUrls: { presbytery: httpsOnly(typeof m?.gov_presbytery_url === "string" ? m.gov_presbytery_url.trim() : undefined), assembly: httpsOnly(typeof m?.gov_assembly_url === "string" ? m.gov_assembly_url.trim() : undefined) },' },
  { file: "app/src/content/registry.ts", re: /      \{ name: "show_presbytery"[^\n]*\n(      \{ name: "forms_source"[^\n]*\n[^\n]*\n)?/,
    to: `      { name: "gov_presbytery_url", label: "노회 사이트 주소(https://… 를 넣으면 상단 ‘노회’가 새 창으로 열립니다. 비우면 ‘노회’가 보이지 않습니다)", type: "text", max: 300, placeholder: "https://", pattern: { re: "^https://[^\\\\s\\\\\\\\]+$", message: "https:// 로 시작하는 주소를 넣어 주세요." } },
      { name: "gov_assembly_url", label: "총회 사이트 주소(https://… 비우면 https://gapck.org)", type: "text", max: 300, placeholder: "https://gapck.org", pattern: { re: "^https://[^\\\\s\\\\\\\\]+$", message: "https:// 로 시작하는 주소를 넣어 주세요." } },
` },
  { file: "app/app/admin/settings/page.tsx", re: /          <li data-edit-field="show_presbytery">[^\n]*\n(          <li data-edit-field="forms_source">[^\n]*\n)?/,
    to: `          <li data-edit-field="gov_presbytery_url">노회 사이트(상단 오른쪽 ‘노회’) — {site.govUrls.presbytery ?? "주소 없음(메뉴에 안 보임)"}</li>
          <li data-edit-field="gov_assembly_url">총회 사이트(상단 오른쪽 ‘총회’) — {site.govUrls.assembly ?? "https://gapck.org(기본)"}</li>
` },
  { file: "app/components/site/site-header.tsx", from: "const { menus, logo, name, denomination, presbytery } = await getSite();\n  const gov = govLinks(presbytery);",
    to: "const { menus, logo, name, denomination, govUrls } = await getSite();\n  const gov = govLinks(govUrls);" },
  { file: "app/test/header.test.ts", re: /  assert\.deepEqual\(GOV_LINKS\.map[^\n]*\n  assert\.deepEqual\(govLinks\(false\)[^\n]*\n  assert\.deepEqual\(govLinks\(true\)[^\n]*\n/,
    to: `  assert.deepEqual(GOV_LINKS.map((l) => [l.label, l.key, l.external]), [["노회", "presbytery", true], ["총회", "assembly", true]]);
  assert.deepEqual(govLinks({}).map((l) => [l.label, l.href]), [["총회", "https://gapck.org"]], "노회 주소가 없으면 노회는 숨고 총회는 기본 주소");
  assert.deepEqual(govLinks({ presbytery: "https://p.example/", assembly: "https://a.example/" }).map((l) => [l.label, l.href]), [["노회", "https://p.example/"], ["총회", "https://a.example/"]]);
` },
  { file: "app/test/header.test.ts", from: 'assert.equal(tips["노회"], "노회행정서식으로 이동합니다");', to: 'assert.equal(tips["노회"], "노회 사이트로 이동합니다");' },
  { file: "app/test/editor.test.ts", re: /  assert\.ok\(toggles\.length >= 3[^\n]*\n  assert\.deepEqual\(menus\.fields\.filter[^\n]*\n  assert\.ok\(validateContent\(menus, \{ forms_source[^\n]*\n[^\n]*\n[^\n]*\n/,
    to: `  assert.ok(toggles.length >= 3 && toggles.every((f) => f.name.startsWith("hide_")));
  assert.deepEqual(menus.fields.filter((f) => f.type !== "toggle").map((f) => f.name), ["gov_presbytery_url", "gov_assembly_url"], "토글 외에는 노회·총회 주소 두 칸");
  assert.ok(validateContent(menus, { gov_presbytery_url: "https://p.example.org/" }).ok);
  assert.ok(!validateContent(menus, { gov_presbytery_url: "http://p.example.org/" }).ok, "https 만");
  assert.ok(!validateContent(menus, { gov_presbytery_url: "javascript:alert(1)" }).ok);
` },
  { file: "app/test/forms.test.ts", re: /  assert\.ok\(getDef\("setting:menus"\)!\.fields\.some\(\(f\) => f\.name === "show_presbytery"[^\n]*\n/, to: "" },
];
for (const pt of PATCHES) {
  const f = join(here, pt.file);
  let t = pt.whole ? "" : readFileSync(f, "utf8");
  if (pt.whole) t = pt.whole;
  else if (pt.re) { if (!pt.re.test(t)) { console.error(`패치 기준을 찾지 못함(업스트림이 바뀜): ${pt.file}`); process.exit(1); } t = t.replace(pt.re, () => pt.to); }
  else if (pt.cut) { if (!pt.cut.test(t)) { console.error(`패치 기준을 찾지 못함(업스트림이 바뀜): ${pt.file}`); process.exit(1); } t = t.replace(pt.cut, "\n"); }
  else { if (t.split(pt.from).length !== 2) { console.error(`패치 기준을 찾지 못함(업스트림이 바뀜): ${pt.file}`); process.exit(1); } t = t.replace(pt.from, () => pt.to); }
  writeFileSync(f, t);
}
// 운영자 전용 npm 스크립트 제거(파일을 뺐으므로 남기면 깨진다)
const pkgPath = join(here, "app/package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
for (const k of ["ops", "backup-all", "new-church"]) delete pkg.scripts[k];
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");
for (const f of ["app/test/forms-source.test.ts"]) rmSync(join(here, f), { force: true }); // 서식 사이트 연동 시험(form_service 폴더 필요) — 이 프로젝트는 연동을 쓰지 않는다
for (const f of stale) rmSync(join(here, f), { force: true });
writeFileSync(manifestPath, JSON.stringify({ upstream: from, tag, commit, dirty, syncedAt: new Date().toISOString(), files }, null, 1) + "\n");
console.log(`\n적용 완료. 다음: cd app && pnpm install && pnpm typecheck && pnpm test`);
