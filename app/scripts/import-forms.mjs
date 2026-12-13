// 노회 서식 폴더(카테고리별 .hwp/.pdf + hwpx/ 아래 .hwpx)를 서식 게시판(/forms)으로 한꺼번에 등록한다.
// 같은 폴더를 여러 번 돌려도 같은 결과(고정 id + INSERT OR REPLACE). 파일 이름 규칙은 src/lib/forms.ts 의 parseFormFile 과 같다.
// 사용: pnpm import-forms <폴더> [--dry-run] [--remote] [--persist-to <D1·R2 저장 폴더>] [--date YYYY-MM-DD]
//   기본은 로컬(3000번 개발 서버가 쓰는 DB·저장소). 시험은 --persist-to 로 따로 만든 폴더에서 먼저 해 본다.
import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { DOC_TYPES, FORM_EXTS, MAX_DOC, categoryBySlug, codeOrder, docKey, encodeForm, parseFormFile, sniffDoc, validateForm } from "../src/lib/forms.ts";

const run = promisify(execFile);
const here = dirname(fileURLToPath(import.meta.url));
const appDir = join(here, "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const dry = flag("--dry-run"), remote = flag("--remote");
const persist = opt("--persist-to");
const valueOpts = new Set(["--persist-to", "--date"]);
const dir = args.find((a, i) => !a.startsWith("--") && !valueOpts.has(args[i - 1]));
const fail = (m) => { console.error(`❌ ${m}`); process.exit(1); };
if (!dir) fail("사용: pnpm import-forms <폴더> [--dry-run] [--remote] [--persist-to <폴더>] [--date YYYY-MM-DD]");
const date = opt("--date") ?? new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail("--date 는 2026-12-11 처럼 적어 주세요.");

const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const q = (v) => (v === null || v === undefined ? "NULL" : `'${String(v).normalize("NFC").replaceAll("'", "''")}'`);
const hid = (...p) => createHash("sha256").update(p.join("|")).digest("hex").slice(0, 32);

// 1) 파일 읽기·분류·내용 확인
const forms = new Map(); // category/code → { category, code, title, files: {ext: {name, bytes, sha, key, path}} }
const problems = [], skipped = [];
for (const path of walk(resolve(dir)).sort()) {
  const name = path.split("/").pop();
  if (!/\.(hwp|hwpx|pdf)$/i.test(name)) { skipped.push(name); continue; }
  const p = parseFormFile(name);
  if (!p) { problems.push(`이름 규칙에 맞지 않음: ${name}`); continue; }
  const data = readFileSync(path);
  if (data.length > MAX_DOC) { problems.push(`10MB 초과: ${name}`); continue; }
  if (sniffDoc(new Uint8Array(data.subarray(0, 64))) !== p.ext) { problems.push(`파일 내용이 ${p.ext} 형식이 아님: ${name}`); continue; }
  const k = `${p.category}/${p.code}`;
  const f = forms.get(k) ?? { category: p.category, code: p.code, title: p.title, note: p.note, files: {} };
  const sha = createHash("sha256").update(data).digest("hex");
  f.files[p.ext] = { name: name.replace(/^\[[^\]]+\]\s/, "").normalize("NFC"), bytes: data.length, sha, key: docKey(sha, p.ext), path };
  forms.set(k, f);
}
for (const f of forms.values()) {
  const v = validateForm({ title: f.title, category: f.category, code: f.code, note: f.note });
  if (!v.ok) problems.push(`${f.code} ${f.title}: ${Object.values(v.errors).join(" ")}`);
}
if (problems.length) { console.error(problems.map((x) => `  - ${x}`).join("\n")); fail(`문제 ${problems.length}건 때문에 멈췄습니다. 고친 뒤 다시 실행하세요.`); }

const list = [...forms.values()].sort((a, b) => codeOrder(a.code) - codeOrder(b.code));
const fileCount = list.reduce((n, f) => n + Object.keys(f.files).length, 0);
const incomplete = list.filter((f) => FORM_EXTS.some((e) => !f.files[e]));
console.log(`서식 ${list.length}건, 파일 ${fileCount}개 (카테고리별: ${[...new Set(list.map((f) => f.category))].map((c) => `${categoryBySlug(c).label} ${list.filter((f) => f.category === c).length}`).join(" · ")})`);
if (incomplete.length) console.log(`⚠️ 형식이 3개가 아닌 서식 ${incomplete.length}건: ${incomplete.slice(0, 5).map((f) => f.code).join(", ")}${incomplete.length > 5 ? " …" : ""}`);
if (skipped.length) console.log(`건너뜀(서식 파일이 아님): ${skipped.join(", ")}`);
if (dry) { console.log("--dry-run: 아무것도 올리지 않았습니다."); process.exit(0); }

// 2) D1: 서식(posts) + 파일(post_files). 같은 번호는 같은 id 라 다시 돌려도 중복되지 않는다
const sql = [];
for (const f of list) {
  const postId = hid("form", f.category, f.code);
  sql.push(`INSERT OR REPLACE INTO posts (id, board, date, title, summary, body, status, published_at) VALUES (${q(postId)}, 'forms', ${q(date)}, ${q(f.title)}, NULL, ${q(encodeForm({ category: f.category, code: f.code, note: f.note }))}, 'published', ${q(`${date}T00:00:00.000Z`)});`);
  FORM_EXTS.forEach((e, i) => {
    const x = f.files[e];
    if (x) sql.push(`INSERT OR REPLACE INTO post_files (id, post_id, ext, name, storage_key, bytes, sha256, sort) VALUES (${q(hid("file", postId, e))}, ${q(postId)}, ${q(e)}, ${q(x.name)}, ${q(x.key)}, ${x.bytes}, ${q(x.sha.slice(0, 32))}, ${i});`);
  });
}
const target = remote ? ["--remote"] : ["--local", ...(persist ? ["--persist-to", resolve(persist)] : [])];
const sqlFile = join(mkdtempSync(join(tmpdir(), "forms-")), "forms.sql");
writeFileSync(sqlFile, sql.join("\n") + "\n");
execFileSync("pnpm", ["exec", "wrangler", "d1", "execute", "DB", ...target, "--file", sqlFile], { cwd: appDir, stdio: "inherit" });

// 3) R2: 파일(같은 내용은 한 번만). 원격은 6개씩 동시에, 로컬 저장소(SQLite)는 동시에 쓰면 잠겨 실패하므로 하나씩. 실패하면 3번까지 다시
const config = JSON.parse(readFileSync(join(appDir, "src/church.config.json"), "utf8"));
const bucket = `church-${config.id}-media`;
const uploads = new Map();
for (const f of list) for (const x of Object.values(f.files)) uploads.set(x.key, x);
const queue = [...uploads.entries()];
let done = 0;
await Promise.all(Array.from({ length: remote ? 6 : 1 }, async () => {
  for (let it = queue.shift(); it; it = queue.shift()) {
    const [key, x] = it;
    for (let attempt = 1; ; attempt++) {
      try { await run("pnpm", ["exec", "wrangler", "r2", "object", "put", `${bucket}/${key}`, "--file", x.path, "--content-type", DOC_TYPES[key.split(".").pop()], ...target], { cwd: appDir }); break; }
      catch (e) { if (attempt >= 3) throw new Error(`R2에 올리지 못했습니다: ${x.name}`, { cause: e }); }
    }
    if (++done % 20 === 0 || done === uploads.size) console.log(`파일 ${done}/${uploads.size}`);
  }
}));
console.log(`✅ 등록 완료: 서식 ${list.length}건, 파일 ${fileCount}개 → ${remote ? "원격" : "로컬"} (${bucket})`);
console.log("   ※ 방문자 화면에는 관리자 '교회 기본 설정'에서 '노회 서식 사용'을 켜야 보입니다.");
