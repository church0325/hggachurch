/** 시드 JSON → Firestore·Cloud Storage. 같은 시드를 여러 번 적용해도 같은 결과(고정 id). 관리자 PIN은 이미 있으면 건드리지 않는다 */
import { createHash } from "node:crypto";
import { rebuildBoardMeta } from "../content/posts";
import { C } from "../db/schema";
import { docId, stamp } from "../server/clock";
import type { MediaStore, Op, Store } from "../server/store";

export type Seed = {
  settings?: Record<string, unknown>;
  lists?: Record<string, unknown[]>;
  posts?: { board: string; date: string; title: string; summary?: string; body?: string; images?: { file: string; alt?: string }[] }[];
};

const hid = (...parts: (string | number)[]) => createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 32);

/** WebP 머리말에서 크기 읽기(VP8 / VP8L / VP8X) */
export function webpSize(b: Uint8Array): { w: number | null; h: number | null } {
  const buf = Buffer.from(b.buffer, b.byteOffset, b.byteLength), tag = buf.toString("ascii", 12, 16);
  if (tag === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  if (tag === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (tag === "VP8L") { const v = buf.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
  return { w: null, h: null };
}

export async function applySeed(db: Store, media: MediaStore, seed: Seed, o: { boards: string[]; readImage: (name: string) => Uint8Array | null }) {
  const ops: Op[] = [];
  const at = stamp();
  const uploads: [string, Uint8Array][] = [];
  if (!(await db.get(C.users, "admin-1")))
    ops.push({ op: "set", col: C.users, id: "admin-1", data: { name: "관리자", pinHash: null, mustChangePin: true, pinFails: 0, lockedUntil: null, active: true, createdAt: at } });
  for (const [key, value] of Object.entries(seed.settings ?? {})) ops.push({ op: "set", col: C.settings, id: docId(key), data: { value, updatedBy: null, updatedAt: at } });
  for (const [listKey, items] of Object.entries(seed.lists ?? {})) ops.push({ op: "set", col: C.lists, id: docId(listKey), data: { items, updatedBy: null, updatedAt: at } });
  // 설정(히어로 배경 등)이 쓰는 /media/site/<이름>.webp 는 시드 폴더 images/<이름> 을 site/<이름> 으로 올린다
  for (const name of new Set([...JSON.stringify(seed.settings ?? {}).matchAll(/\/media\/site\/([A-Za-z0-9._-]+\.webp)/g)].map((m) => m[1]))) {
    const bytes = o.readImage(name);
    if (!bytes) throw new Error(`설정이 쓰는 이미지가 없습니다: ${name}`);
    uploads.push([`site/${name}`, bytes]);
  }
  const boards = new Set<string>();
  for (const p of seed.posts ?? []) {
    if (!o.boards.includes(p.board)) throw new Error(`게시판 '${p.board}'은 설정의 boards에 없습니다`);
    const images = (p.images ?? []).map((im) => {
      const bytes = o.readImage(im.file);
      if (!bytes) throw new Error(`이미지가 없습니다: ${im.file}`);
      const key = `posts/${p.board}/${p.date}/${im.file}`;
      const thumb = o.readImage(im.file.replace(/\.webp$/, ".thumb.webp"));
      const thumbKey = thumb ? key.replace(/\.webp$/, ".thumb.webp") : null;
      uploads.push([key, bytes]); if (thumb && thumbKey) uploads.push([thumbKey, thumb]);
      const { w, h } = webpSize(bytes);
      ops.push({ op: "set", col: C.media, id: docId(key), data: { storageKey: key, thumbKey, mime: "image/webp", width: w, height: h, bytes: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex"), alt: im.alt ?? "", refs: 1, createdAt: at } });
      return { key, thumbKey, alt: im.alt ?? null, width: w, height: h };
    });
    ops.push({ op: "set", col: C.posts, id: hid("post", p.board, p.date, p.title), data: {
      board: p.board, date: p.date, title: p.title, summary: p.summary ?? null, body: p.body ?? null, status: "published", authorId: null,
      publishedAt: `${p.date}T00:00:00.000Z`, deletedAt: null, version: 1, createdAt: `${p.date}T00:00:00.000Z`, updatedAt: at,
      images, photoCount: images.length, cover: images[0] ? { key: images[0].key, thumbKey: images[0].thumbKey } : null, service: null,
    } });
    boards.add(p.board);
  }
  for (const [key, bytes] of uploads) await media.put(key, bytes, "image/webp");
  await db.batch(ops);
  for (const b of boards) await rebuildBoardMeta(db, b);
  return { docs: ops.length, uploads: uploads.length };
}
