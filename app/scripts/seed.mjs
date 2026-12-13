// 시드 JSON → SQL 변환 후 로컬 또는 원격 D1에 적용. 같은 시드를 여러 번 적용해도 같은 결과(고정 id + INSERT OR REPLACE).
// 사용: node scripts/seed.mjs [시드파일] [--remote]   (생략 시 환경변수 SEED_FILE, 그것도 없으면 ../seeds/_example/seed.json, 로컬)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const remote = args.includes("--remote");
const file = resolve(args.find((a) => !a.startsWith("--")) ?? process.env.SEED_FILE ?? join(here, "../../seeds/_example/seed.json"));
const seed = JSON.parse(readFileSync(file, "utf8"));
const config = JSON.parse(readFileSync(join(here, "../src/church.config.json"), "utf8"));

const q = (v) => (v === null || v === undefined ? "NULL" : `'${String(v).normalize("NFC").replaceAll("'", "''")}'`);
const hid = (...parts) => createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 32);
const sql = [];
// 관리자 계정은 없을 때만 만든다(재시드가 PIN을 초기화하면 안 되므로 IGNORE). 초기 PIN은 000000, 첫 로그인 때 변경 강제
sql.push("INSERT OR IGNORE INTO users (id, name, must_change_pin) VALUES ('admin-1', '관리자', 1);");

for (const [key, value] of Object.entries(seed.settings ?? {}))
  sql.push(`INSERT OR REPLACE INTO site_settings (key, value) VALUES (${q(key)}, ${q(JSON.stringify(value))});`);
for (const [listKey, items] of Object.entries(seed.lists ?? {}))
  items.forEach((item, i) =>
    sql.push(`INSERT OR REPLACE INTO list_items (id, list_key, sort, published) VALUES (${q(hid("li", listKey, i))}, ${q(listKey)}, ${i}, ${q(JSON.stringify(item))});`));
const seedDir = dirname(file);
const uploads = []; // 이미지 파일 → R2 키
// 설정(히어로 배경 등)이 쓰는 /media/site/<이름>.webp 는 시드 폴더 images/<이름> 을 R2의 site/<이름> 으로 올린다
for (const name of new Set([...JSON.stringify(seed.settings ?? {}).matchAll(/\/media\/site\/([A-Za-z0-9._-]+\.webp)/g)].map((m) => m[1]))) {
  const f = join(seedDir, "images", name);
  if (!existsSync(f)) { console.error(`설정이 쓰는 이미지가 없습니다: ${f}`); process.exit(1); }
  uploads.push([f, `site/${name}`, "image/webp"]);
}
const imageSize = (f) => { // WebP 헤더에서 크기 읽기(VP8 / VP8L / VP8X)
  const b = readFileSync(f);
  if (b.toString("ascii", 12, 16) === "VP8X") return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
  if (b.toString("ascii", 12, 16) === "VP8 ") return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
  if (b.toString("ascii", 12, 16) === "VP8L") { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
  return { w: null, h: null };
};
for (const p of seed.posts ?? []) {
  if (!config.boards.includes(p.board)) { console.error(`게시판 '${p.board}'은 설정의 boards에 없습니다`); process.exit(1); }
  const postId = hid("post", p.board, p.date, p.title);
  const imgs = (p.images ?? []).map((im, i) => {
    const f = join(seedDir, "images", im.file);
    if (!existsSync(f)) { console.error(`이미지가 없습니다: ${f}`); process.exit(1); }
    const key = `posts/${p.board}/${p.date}/${im.file}`;
    const thumbFile = join(seedDir, "images", im.file.replace(/\.webp$/, ".thumb.webp"));
    const thumbKey = existsSync(thumbFile) ? key.replace(/\.webp$/, ".thumb.webp") : null;
    uploads.push([f, key, "image/webp"]); if (thumbKey) uploads.push([thumbFile, thumbKey, "image/webp"]);
    const { w, h } = imageSize(f);
    const sha = createHash("sha256").update(readFileSync(f)).digest("hex");
    return { id: hid("media", key), key, thumbKey, w, h, bytes: statSync(f).size, sha, alt: im.alt ?? "", sort: i };
  });
  for (const m of imgs)
    sql.push(`INSERT OR REPLACE INTO media (id, storage_key, thumb_key, mime, width, height, bytes, sha256, alt) VALUES (${q(m.id)}, ${q(m.key)}, ${q(m.thumbKey)}, 'image/webp', ${m.w ?? "NULL"}, ${m.h ?? "NULL"}, ${m.bytes}, ${q(m.sha)}, ${q(m.alt)});`);
  sql.push(`INSERT OR REPLACE INTO posts (id, board, date, title, summary, body, cover_media_id, status, published_at) VALUES (${q(postId)}, ${q(p.board)}, ${q(p.date)}, ${q(p.title)}, ${q(p.summary)}, ${q(p.body)}, ${imgs[0] ? q(imgs[0].id) : "NULL"}, 'published', ${q(p.date + "T00:00:00.000Z")});`);
  for (const m of imgs) sql.push(`INSERT OR REPLACE INTO post_media (post_id, media_id, sort) VALUES (${q(postId)}, ${q(m.id)}, ${m.sort});`);
}

const tmp = join(mkdtempSync(join(tmpdir(), "seed-")), "seed.sql");
writeFileSync(tmp, sql.join("\n") + "\n");
execFileSync("pnpm", ["exec", "wrangler", "d1", "execute", "DB", remote ? "--remote" : "--local", "--file", tmp], { cwd: join(here, ".."), stdio: "inherit" });
const bucket = `church-${config.id}-media`;
for (const [f, key, type] of uploads)
  execFileSync("pnpm", ["exec", "wrangler", "r2", "object", "put", `${bucket}/${key}`, "--file", f, "--content-type", type, remote ? "--remote" : "--local"], { cwd: join(here, ".."), stdio: "ignore" });
if (uploads.length) console.log(`이미지 ${uploads.length}개를 R2(${remote ? "원격" : "로컬"}) ${bucket}에 올림`);
console.log(`시드 적용: ${sql.length}개 문장, ${remote ? "원격" : "로컬"} D1 (${file})`);
