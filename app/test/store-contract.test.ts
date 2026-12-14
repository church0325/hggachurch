import assert from "node:assert/strict";
import { test } from "node:test";
import { deletePost, savePost, unpublishPost } from "../src/content/posts";
import { listPosts, getPost, listYears } from "../src/db/posts";
import { C } from "../src/db/schema";
import { FirestoreStore } from "../src/server/firestore-store";
import { MemoryMedia, MemoryStore } from "../src/server/memory-store";
import { StorageMedia } from "../src/server/storage-media";
import type { MediaStore, Store } from "../src/server/store";

/**
 * 같은 계약 시험을 메모리 구현과 Firestore·Cloud Storage 에뮬레이터 구현 양쪽에 돌린다(docs/05 §7.1).
 * 에뮬레이터는 `firebase emulators:exec "pnpm test"`(pnpm test:emu)로 켠 때만 돈다.
 */
const emu = !!process.env.FIRESTORE_EMULATOR_HOST;
const backends: { name: string; make: () => { db: Store; media: MediaStore } }[] = [
  { name: "메모리", make: () => ({ db: new MemoryStore(), media: new MemoryMedia() }) },
  ...(emu ? [{ name: "Firestore 에뮬레이터", make: () => ({ db: new FirestoreStore("hggachurch"), media: new StorageMedia("hggachurch.firebasestorage.app", "hggachurch") }) }] : []),
];
const uid = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

for (const { name, make } of backends) {
  test(`[${name}] 문서: 읽기·덮어쓰기·병합·삭제·묶음`, async () => {
    const { db } = make(), col = uid();
    assert.equal(await db.get(col, "a"), undefined);
    await db.set(col, "a", { x: 1, when: new Date("2026-01-02T03:04:05Z"), nested: { y: [1, 2] } });
    const a = await db.get(col, "a");
    assert.equal(a?.id, "a"); assert.equal(a?.x, 1); assert.deepEqual(a?.nested, { y: [1, 2] });
    assert.equal((a?.when as Date).toISOString(), "2026-01-02T03:04:05.000Z");
    await db.merge(col, "a", { z: 2 });
    assert.deepEqual([(await db.get(col, "a"))?.x, (await db.get(col, "a"))?.z], [1, 2]);
    await db.set(col, "a", { only: true });
    assert.equal((await db.get(col, "a"))?.x, undefined);
    await db.batch([{ op: "set", col, id: "b", data: { n: 1 } }, { op: "set", col, id: "c", data: { n: 2 } }, { op: "delete", col, id: "a" }]);
    assert.deepEqual((await db.getMany(col, ["a", "b", "c"])).map((d) => d?.id), [undefined, "b", "c"]);
    assert.equal(await db.count(col), 2);
    await db.delete(col, "b");
    assert.equal(await db.count(col), 1);
  });

  test(`[${name}] 질의: 조건·정렬·쪽·커서`, async () => {
    const { db } = make(), col = uid();
    for (let i = 1; i <= 7; i++) await db.set(col, `d${i}`, { grp: i % 2 ? "odd" : "even", n: i, date: `2026-0${i}-01` });
    const ids = async (q: Parameters<Store["list"]>[1]) => (await db.list(col, q)).map((d) => d.id);
    assert.deepEqual(await ids({ where: [["grp", "==", "odd"]], order: [["n", "desc"]] }), ["d7", "d5", "d3", "d1"]);
    assert.deepEqual(await ids({ order: [["n", "asc"]], limit: 2, offset: 2 }), ["d3", "d4"]);
    assert.deepEqual(await ids({ where: [["date", ">=", "2026-03-"], ["date", "<", "2026-05-"]], order: [["date", "asc"]] }), ["d3", "d4"]);
    assert.deepEqual(await ids({ order: [["n", "desc"]], startAfter: [5], limit: 1 }), ["d4"]);
    assert.deepEqual(await ids({ order: [["n", "asc"]], startAfter: [5], limit: 1 }), ["d6"]);
    assert.deepEqual(await ids({ order: [["id", "asc"]], startAfter: ["d5"] }), ["d6", "d7"]);
    assert.equal(await db.count(col, [["grp", "==", "even"]]), 3);
    assert.equal(await db.count(col, [["n", ">", 3]]), 4);
  });

  test(`[${name}] 트랜잭션: 읽고 쓰기, 덮어쓰기 충돌 없이 하나만 성공`, async () => {
    const { db } = make(), col = uid();
    await db.set(col, "v", { version: 1 });
    const bump = () => db.tx(async (t) => { const cur = await t.get(col, "v"); t.set(col, "v", { version: (cur!.version as number) + 1 }); });
    await Promise.all([bump(), bump(), bump()]);
    assert.equal((await db.get(col, "v"))?.version, 4, "동시에 세 번 올려도 모두 반영(재시도)");
  });

  test(`[${name}] 사진 저장소: 쓰기·읽기·구간·목록·삭제`, async () => {
    const { media } = make(), p = `_t/${uid()}`;
    assert.equal(await media.get(`${p}/a.mp4`), null);
    await media.put(`${p}/a.mp4`, new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), "video/mp4");
    const h = await media.head(`${p}/a.mp4`);
    assert.equal(h?.size, 10); assert.equal(h?.contentType, "video/mp4");
    assert.deepEqual([...new Uint8Array(await new Response((await media.get(`${p}/a.mp4`))!.body).arrayBuffer())], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    assert.deepEqual([...new Uint8Array(await new Response((await media.get(`${p}/a.mp4`, { offset: 2, length: 3 }))!.body).arrayBuffer())], [2, 3, 4]);
    assert.deepEqual((await media.list(`${p}/`)).map((o) => o.key), [`${p}/a.mp4`]);
    await media.delete([`${p}/a.mp4`]);
    assert.equal(await media.head(`${p}/a.mp4`), null);
  });

  test(`[${name}] 게시판: 쪽 나누기·연도 탭·이전/다음 글·삭제/내리기`, async () => {
    const { db } = make();
    (globalThis as { __store?: Store }).__store = db;
    const board = uid();
    // 시험 간 간섭을 피하려고 이 시험 전용 게시판 이름을 쓰지 못하므로(게시판 목록 검증 없음), 새 컬렉션 대신 시각 접두어 제목으로 구분한다
    const ids: string[] = [];
    for (const [d, t] of [["2026-03-01", "셋"], ["2026-02-01", "둘"], ["2025-12-01", "하나"]]) {
      const r = await savePost(db, board, { title: `${uid()}-${t}`, date: d }, "published", "u1");
      assert.ok(r.ok); ids.push((r as { id: string }).id);
    }
    const mine = (rows: { id: string }[]) => rows.filter((r) => ids.includes(r.id)).map((r) => r.id);
    const page = await listPosts(board, 1, undefined, 10);
    assert.deepEqual(mine(page.rows), ids, "최신 날짜순");
    assert.deepEqual(mine((await listPosts(board, 1, "2026", 10)).rows), [ids[0], ids[1]]);
    assert.ok((await listYears(board)).includes("2025") && (await listYears(board)).includes("2026"));
    const mid = await getPost(board, ids[1]);
    assert.equal(mid?.newer?.id, ids[0]); assert.equal(mid?.older?.id, ids[2]);
    assert.equal(await getPost("gallery", ids[1]), null, "다른 게시판");
    assert.equal(await unpublishPost(db, board, ids[1]), true);
    assert.equal(await getPost(board, ids[1]), null, "내린 글은 방문자에게 안 보인다");
    assert.equal(await deletePost(db, board, ids[2]), true);
    assert.deepEqual(mine((await listPosts(board, 1, undefined, 10)).rows), [ids[0]]);
    assert.ok(!(await listYears(board)).includes("2025"), "삭제하면 연도 집계에서 빠진다");
    void C;
  });
}
