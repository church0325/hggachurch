/** 사진을 받아 ZIP 한 개를 만든다(브라우저에서 실행, 시험은 Node) */
import { zipParts } from "./zip";

export const PART_BYTES = 500 * 1024 * 1024;
const TRIES = 3;

export function planParts<T extends { bytes: number }>(files: T[], max = PART_BYTES): T[][] {
  const out: T[][] = [];
  let size = 0;
  for (const f of files) {
    if (!out.length || size + f.bytes > max) { out.push([]); size = 0; }
    out[out.length - 1].push(f);
    size += f.bytes;
  }
  return out;
}

export async function buildArchive(o: {
  manifest: Record<string, unknown>;
  data?: unknown;
  keys: string[];
  /** 저장소에 없으면 null, 통신 실패는 throw */
  fetchFile: (key: string) => Promise<Uint8Array | null>;
  onProgress?: (done: number, total: number) => void;
}): Promise<{ parts: Uint8Array[]; missing: string[] }> {
  const entries: { name: string; data: Uint8Array }[] = [], files: string[] = [], missing: string[] = [];
  for (const [i, key] of o.keys.entries()) {
    let bytes: Uint8Array | null = null;
    for (let attempt = 1; ; attempt++) {
      try { bytes = await o.fetchFile(key); break; }
      catch (e) { if (attempt >= TRIES) throw new Error(`사진을 받지 못했습니다: ${key}`, { cause: e }); }
    }
    if (bytes) { entries.push({ name: `media/${key}`, data: bytes }); files.push(key); } else missing.push(key);
    o.onProgress?.(i + 1, o.keys.length);
  }
  const json = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
  const head = [{ name: "manifest.json", data: json({ ...o.manifest, files, missing }) }];
  if (o.data !== undefined) head.push({ name: "data.json", data: json(o.data) });
  return { parts: zipParts([...head, ...entries]), missing };
}
