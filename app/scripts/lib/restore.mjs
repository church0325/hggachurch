// 백업 ZIP 읽기(docs/13 §4.5). 문서를 되돌려 넣는 일은 src/lib/restore.ts 가 한다. ZIP은 관리자 화면이 만든 무압축 형식만 읽는다.
import { readFileSync } from "node:fs";
import path from "node:path";
import { crc32 } from "node:zlib";

const FORMAT = 2; // src/lib/backup.ts 의 BACKUP_FORMAT 과 같아야 한다
// 폴더 이름은 점으로 시작할 수 없어 '..'로 밖을 가리킬 수 없다
const MEDIA_NAME = /^media\/((?:site|posts)(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)+)$/;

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
    if (manifest.format !== FORMAT) throw new Error(`지원하지 않는 백업 형식입니다: ${name}`);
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
  const wanted = new Set([...JSON.stringify([tables.settings, tables.lists]).matchAll(/\/media\/(site\/[A-Za-z0-9._-]+)/g)].map((m) => m[1]));
  for (const m of tables.media ?? []) for (const k of [m.storageKey, m.thumbKey]) if (k) wanted.add(k);
  return { tables, media, missing: [...wanted].filter((k) => !media.has(k)) };
}

export async function withRetry(fn, waitMs = 3000, tries = 3) {
  for (let attempt = 1; ; attempt++) {
    try { return await fn(); }
    catch (e) {
      if (attempt >= tries) throw e;
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}

/** 마지막 줄. 빠진 사진이 있으면 성공으로 보이지 않게 한다 */
export function resultLine(posts, photos, missing) {
  if (!missing.length) return `✅ 복원 완료: 글 ${posts}건, 사진 ${photos}개`;
  return `⚠️ 글 ${posts}건과 사진 ${photos}개를 되돌렸지만 사진 ${missing.length}개가 빠진 상태입니다. 연도별 사진 파일(나눠 받았다면 모든 부)을 함께 지정했는지 확인하세요.`;
}
