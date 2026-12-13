// 백업 ZIP 읽기와 복원 SQL(docs/13 §4.5). ZIP은 관리자 화면이 만든 무압축 형식만 읽는다.
import { readFileSync } from "node:fs";
import path from "node:path";
import { crc32 } from "node:zlib";

/** 담는 표. 삽입 순서(외래키: media·posts 다음에 post_media). src/lib/backup.ts의 INCLUDED_TABLES와 같아야 한다 */
const ORDER = ["site_settings", "list_items", "blocks", "media", "posts", "post_media", "post_files"];
// 폴더 이름은 점으로 시작할 수 없어 '..'로 밖을 가리킬 수 없다
const MEDIA_NAME = /^media\/((?:site|posts|files)(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)+)$/;

export function readZip(file) {
  const buf = readFileSync(file), name = path.basename(file);
  const bad = () => new Error(`백업 파일이 아니거나 깨졌습니다: ${name}`);
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0 || end + 22 > buf.length) throw bad();
  const out = new Map();
  let at = buf.readUInt32LE(end + 16);
  for (let i = 0; i < buf.readUInt16LE(end + 10); i++) {
    if (at + 46 > buf.length || buf.readUInt32LE(at) !== 0x02014b50 || buf.readUInt16LE(at + 10) !== 0) throw bad();
    const size = buf.readUInt32LE(at + 20), nameLen = buf.readUInt16LE(at + 28), local = buf.readUInt32LE(at + 42);
    const entry = buf.toString("utf8", at + 46, at + 46 + nameLen);
    if (local + 30 > buf.length) throw bad();
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    if (start + size > buf.length) throw bad();
    const data = buf.subarray(start, start + size);
    if (crc32(data) !== buf.readUInt32LE(at + 16)) throw bad(); // 손상된 사진·본문을 올리지 않는다
    out.set(entry, data);
    at += 46 + nameLen + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return out;
}

/** 기본 파일 1개 + 연도 파일들 → 표, 사진, 빠진 사진 목록 */
export function loadBackup(paths, churchId) {
  const media = new Map();
  let tables = null, bases = 0;
  for (const p of paths) {
    const name = path.basename(p);
    let zip, manifest, data;
    try {
      zip = readZip(p);
      manifest = JSON.parse(zip.get("manifest.json").toString("utf8"));
      if (!manifest || typeof manifest !== "object") throw new Error();
      if (manifest.kind === "base") data = JSON.parse(zip.get("data.json").toString("utf8"));
    } catch { throw new Error(`백업 파일이 아니거나 깨졌습니다(파일이 없는 경우 포함): ${name}`); }
    if (manifest.format !== 1) throw new Error(`지원하지 않는 백업 형식입니다: ${name}`);
    if (manifest.church !== churchId) throw new Error(`${name}은 교회 '${manifest.church}'의 백업입니다. 지금 교회는 '${churchId}'입니다.`);
    if (manifest.kind === "base") { bases++; tables = data?.tables; }
    for (const [entry, bytes] of zip) {
      if (entry === "manifest.json" || (entry === "data.json" && manifest.kind === "base")) continue;
      const key = entry.match(MEDIA_NAME)?.[1];
      if (!key) throw new Error(`허용하지 않는 항목이 있습니다: ${name} 안의 ${entry}`);
      media.set(key, bytes);
    }
  }
  if (bases !== 1 || !tables) throw new Error(`기본 자료 파일(backup-…-base-….zip)이 정확히 1개 필요합니다(지금 ${bases}개).`);
  const wanted = new Set([...JSON.stringify([tables.site_settings, tables.list_items, tables.blocks]).matchAll(/\/media\/(site\/[A-Za-z0-9._-]+)/g)].map((m) => m[1]));
  for (const m of tables.media ?? []) for (const k of [m.storage_key, m.thumb_key]) if (k) wanted.add(k);
  for (const f of tables.post_files ?? []) if (f.storage_key) wanted.add(f.storage_key);
  return { tables, media, missing: [...wanted].filter((k) => !media.has(k)) };
}

const value = (v) => (v === null || v === undefined ? "NULL" : typeof v === "number" ? String(v) : `'${String(v).replaceAll("'", "''")}'`);

// D1은 문장 하나가 10만 바이트를 넘으면 거절한다. 긴 값은 비워 넣은 뒤 조각을 이어 붙인다
const MAX_STATEMENT = 90_000;
const CHUNK_CHARS = 20_000; // 글자당 최대 3바이트(또는 따옴표 2바이트)라 한도 안
const KEY_COLUMNS = { site_settings: ["key"], list_items: ["id"], blocks: ["id"], media: ["id"], posts: ["id"], post_media: ["post_id", "media_id"], post_files: ["id"] };

function chunks(text) {
  const out = [];
  for (let i = 0; i < text.length; ) {
    let end = Math.min(i + CHUNK_CHARS, text.length);
    const last = text.charCodeAt(end - 1);
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end--; // 이모지 가운데를 자르지 않는다
    out.push(text.slice(i, end));
    i = end;
  }
  return out;
}

function insertRow(table, row) {
  const cols = Object.keys(row);
  if (!cols.every((c) => /^[a-z_0-9]+$/.test(c))) throw new Error(`잘못된 열 이름: ${table}`);
  const insert = (r) => `INSERT OR REPLACE INTO ${table} (${cols.join(", ")}) VALUES (${cols.map((c) => value(r[c])).join(", ")});`;
  const whole = insert(row);
  if (Buffer.byteLength(whole) < MAX_STATEMENT) return [whole];
  const long = cols.filter((c) => typeof row[c] === "string" && row[c].length > 1000 && !KEY_COLUMNS[table].includes(c));
  const where = KEY_COLUMNS[table].map((c) => `${c} = ${value(row[c])}`).join(" AND ");
  return [insert({ ...row, ...Object.fromEntries(long.map((c) => [c, ""])) }),
    ...long.flatMap((c) => chunks(row[c]).map((part) => `UPDATE ${table} SET ${c} = ${c} || ${value(part)} WHERE ${where};`))];
}

export function restoreStatements(tables, { replace }) {
  const unknown = Object.keys(tables).filter((t) => !ORDER.includes(t));
  if (unknown.length) throw new Error(`복원 대상이 아닌 표: ${unknown.join(", ")}`);
  const sql = replace ? [...ORDER].reverse().map((t) => `DELETE FROM ${t};`) : [];
  for (const t of ORDER) for (const row of tables[t] ?? []) sql.push(...insertRow(t, row));
  return sql;
}

export const restoreSql = (tables, options) => restoreStatements(tables, options).join("\n") + "\n";

export function withRetry(fn, waitMs = 3000, tries = 3) {
  for (let attempt = 1; ; attempt++) {
    try { return fn(); }
    catch (e) {
      if (attempt >= tries) throw e;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, waitMs);
    }
  }
}

/** 마지막 줄. 빠진 사진이 있으면 성공으로 보이지 않게 한다 */
export function resultLine(posts, photos, missing) {
  if (!missing.length) return `✅ 복원 완료: 글 ${posts}건, 사진 ${photos}개`;
  return `⚠️ 글 ${posts}건과 사진 ${photos}개를 되돌렸지만 사진 ${missing.length}개가 빠진 상태입니다. 연도별 사진 파일(나눠 받았다면 모든 부)을 함께 지정했는지 확인하세요.`;
}
