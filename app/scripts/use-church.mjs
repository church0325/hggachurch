// 교회 설정 파일을 앱 안(src/church.config.json)으로 복사한다. 앱 폴더 밖 파일은 빌드가 읽지 못하기 때문(docs/04 S9).
// 사용: pnpm use-church [설정파일경로]  (생략 시 CHURCH_CONFIG 환경변수, 그것도 없으면 seeds/_example)
// --if-missing: 이미 복사본이 있으면 건너뜀(dev/build 전처리용)
import { randomBytes } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { ID_RE } from "./lib/id.mjs";
import { generateVapid } from "./lib/vapid.mjs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dest = resolve(here, "../src/church.config.json");
const args = process.argv.slice(2);
const ifMissing = args.includes("--if-missing");
const given = args.find((a) => !a.startsWith("--")) ?? process.env.CHURCH_CONFIG;
const wr = resolve(here, "../wrangler.jsonc");
if (ifMissing && existsSync(dest) && existsSync(wr) && existsSync(resolve(here, "../.dev.vars"))) process.exit(0);
const src = given ? resolve(given) : resolve(here, "../../seeds/_example/church.config.json");
if (!existsSync(src)) { console.error(`설정 파일이 없습니다: ${src}`); process.exit(1); }
const cfg = JSON.parse(readFileSync(src, "utf8"));
const need = ["id", "name", "theme", "menus", "boards"];
const miss = need.filter((k) => !(k in cfg));
if (miss.length) { console.error(`필수 항목 누락: ${miss.join(", ")}`); process.exit(1); }
if (!ID_RE.test(cfg.id)) { console.error("id는 영문 소문자·숫자·하이픈, 2~31자"); process.exit(1); }
const errs = [];
const BOARD_IDS = ["bulletin", "news", "gallery", "mission", "notice", "story", "sermon"]; // src/church.ts의 BOARD_IDS와 같아야 한다
if (cfg.boards.length > 5) errs.push("게시판은 최대 5개");
for (const b of cfg.boards) if (!BOARD_IDS.includes(b)) errs.push(`알 수 없는 게시판 '${b}' (가능: ${BOARD_IDS.join(", ")})`);
if (new Set(cfg.boards).size !== cfg.boards.length) errs.push("게시판이 중복됨");
for (const k of ["primary", "accent", "background"]) if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(cfg.theme?.[k] ?? "")) errs.push(`theme.${k}는 #RGB 또는 #RRGGBB 색이어야 함`);
if (cfg.logo && !String(cfg.logo.src ?? "").startsWith("/")) errs.push("logo.src는 /로 시작하는 주소");
if ((cfg.quickLinks ?? []).length > 6) errs.push("바로가기는 최대 6칸");
for (const q of cfg.quickLinks ?? []) {
  if (!q.label || !q.href?.startsWith("/")) errs.push(`바로가기 오류: ${JSON.stringify(q)}`);
  if (q.image && !String(q.image).startsWith("/")) errs.push(`바로가기 이미지는 /로 시작: ${q.label}`);
  if (q.feature && typeof cfg.features?.[q.feature] !== "boolean") errs.push(`바로가기 '${q.label}'의 feature '${q.feature}'가 features에 없음`);
}
if (cfg.menus.length > 7) errs.push("대메뉴는 최대 7개");
if (cfg.theme?.font && !["sans", "serif"].includes(cfg.theme.font)) errs.push("theme.font는 sans 또는 serif");
const ids = new Set();
for (const m of cfg.menus) {
  if (!m.id || !m.label || !m.href?.startsWith("/")) errs.push(`메뉴 항목 오류: ${JSON.stringify(m)} (id·label·href(/로 시작) 필요)`);
  if (ids.has(m.id)) errs.push(`메뉴 id 중복: ${m.id}`);
  ids.add(m.id);
  if (m.feature && typeof cfg.features?.[m.feature] !== "boolean") errs.push(`메뉴 '${m.id}'의 feature '${m.feature}'가 features에 없음`);
  for (const c of m.children ?? []) if (!c.label || !c.href?.startsWith("/")) errs.push(`하위 메뉴 오류(${m.id}): ${JSON.stringify(c)}`);
  if (m.children && m.children.length > 8) errs.push(`메뉴 '${m.id}'의 하위 메뉴는 최대 8개`);
}
if (errs.length) { console.error("설정 오류:\n- " + errs.join("\n- ")); process.exit(1); }
copyFileSync(src, dest);
console.log(`교회 설정 적용: ${cfg.name} (${cfg.id}) ← ${src}`);
// 로컬 개발용 wrangler.jsonc(없을 때만). 실제 배포용은 provision 스크립트가 진짜 D1 id로 생성한다
if (!existsSync(wr)) {
  const tpl = readFileSync(resolve(here, "../wrangler.template.jsonc"), "utf8");
  writeFileSync(wr, tpl.replaceAll("{{ID}}", cfg.id).replaceAll("{{DB_ID}}", "00000000-0000-0000-0000-000000000000"));
  console.log("로컬 개발용 wrangler.jsonc 생성");
}
// 로컬 개발용 비밀값(.dev.vars, 없을 때만 무작위 생성). 배포 환경의 비밀값은 provision이 따로 등록한다
const dv = resolve(here, "../.dev.vars");
if (!existsSync(dv)) {
  writeFileSync(dv, `SESSION_SECRET=${randomBytes(32).toString("hex")}\nPIN_PEPPER=${randomBytes(32).toString("hex")}\n`);
  console.log("로컬 개발용 .dev.vars 생성");
}
if (cfg.features?.push === true && !/^VAPID_PRIVATE_KEY=/m.test(readFileSync(dv, "utf8"))) {
  const v = generateVapid();
  appendFileSync(dv, `VAPID_PUBLIC_KEY=${v.VAPID_PUBLIC_KEY}\nVAPID_PRIVATE_KEY=${v.VAPID_PRIVATE_KEY}\n`);
  console.log("로컬 개발용 VAPID 키 생성");
}
