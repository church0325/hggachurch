import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { test } from "node:test";
import { hexToRgb, iconPixels, makeIconPng } from "../src/lib/png";

test("설치 아이콘 PNG: 규격(서명·IHDR·IDAT·IEND)과 픽셀(바탕·십자가)", async () => {
  const png = await makeIconPng(192, "#1e3a5f", "#ffffff");
  assert.deepEqual([...png.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const dv = new DataView(png.buffer, png.byteOffset);
  assert.equal(dv.getUint32(16), 192); assert.equal(dv.getUint32(20), 192);
  // 청크를 순서대로 읽어 IDAT를 풀고, CRC는 건너뛴다
  let p = 8; const types: string[] = []; let idat = new Uint8Array(0);
  while (p < png.length) { const len = dv.getUint32(p); const t = String.fromCharCode(...png.slice(p + 4, p + 8)); types.push(t); if (t === "IDAT") idat = png.slice(p + 8, p + 8 + len); p += 12 + len; }
  assert.deepEqual(types, ["IHDR", "IDAT", "IEND"]);
  const raw = inflateSync(idat);
  assert.equal(raw.length, (192 * 3 + 1) * 192);
  const px = (x: number, y: number) => [...raw.slice(y * (192 * 3 + 1) + 1 + x * 3, y * (192 * 3 + 1) + 4 + x * 3)];
  assert.deepEqual(px(0, 0), [0x1e, 0x3a, 0x5f], "구석은 바탕색");
  assert.deepEqual(px(96, 96), [255, 255, 255], "가운데는 십자가");
});

test("아이콘 십자가는 가운데 60% 안에만(마스크에 안 잘림)", () => {
  const s = 100; const raw = iconPixels(s, [0, 0, 0], [255, 255, 255]);
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const white = raw[y * (s * 3 + 1) + 1 + x * 3] === 255;
    if (white) assert.ok(x >= 20 && x < 80 && y >= 20 && y < 80, `${x},${y}`);
  }
  assert.deepEqual(hexToRgb("#fff"), [255, 255, 255]);
});

test("알림 누름: 주소를 적어 두고 열린 화면에 알리며, 화면은 한 번만 읽어 사이트 안으로만 이동", async () => {
  const { GET } = await import("../app/sw.js/route");
  const { takePending, safePath } = await import("../src/lib/pending-open");
  const src = await (await GET()).text();
  const mem = new Map<string, Map<string, Response>>();
  const caches = { open: async (n: string) => { const m = mem.get(n) ?? new Map(); mem.set(n, m); return { put: async (k: string, v: Response) => void m.set(k, v), match: async (k: string) => m.get(k)?.clone(), delete: async (k: string) => m.delete(k) }; } };
  const run = async (data: unknown, windows: unknown[]) => {
    const on: Record<string, (e: unknown) => void> = {}; const opened: string[] = [];
    const self = { addEventListener: (n: string, f: (e: unknown) => void) => { on[n] = f; }, clients: { matchAll: async () => windows, openWindow: async (u: string) => void opened.push(u) } };
    new Function("self", "caches", "location", src)(self, caches, { origin: "https://c.example" });
    let done: Promise<unknown> = Promise.resolve();
    on.notificationclick({ notification: { close() {}, data }, waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    return opened;
  };
  assert.deepEqual(await run({ url: "/worship" }, []), ["/worship"]);
  assert.equal(await takePending(caches as never), "/worship");
  assert.equal(await takePending(caches as never), null, "한 번만");
  const sent: unknown[] = [];
  assert.deepEqual(await run({ url: "/about/staff" }, [{ postMessage: (m: unknown) => sent.push(m), focus: async () => {} }]), []);
  assert.deepEqual(sent, [{ type: "open", path: "/about/staff" }]);
  assert.equal(await takePending(caches as never, Date.now() + 120_000), null, "오래된 것은 버림");
  assert.deepEqual(await run({ url: "https://evil.example/x" }, []), ["/"]);
  for (const bad of ["//evil.example", "/\\evil", "https://x", "a b", 3]) assert.equal(safePath(bad), null, String(bad));
});

test("아이콘 숫자: 알림이 올 때마다 1씩 늘고, 앱을 열면 지워지며, 배지를 못 써도 알림은 뜬다", async () => {
  const { GET } = await import("../app/sw.js/route");
  const { clearBadge } = await import("../src/lib/pending-open");
  const src = await (await GET()).text();
  const mem = new Map<string, Response>();
  const caches = { open: async () => ({ put: async (k: string, v: Response) => void mem.set(k, v), match: async (k: string) => mem.get(k)?.clone(), delete: async (k: string) => mem.delete(k) }) };
  const badges: number[] = []; let shown = 0;
  const run = async (navigator: object) => {
    const on: Record<string, (e: unknown) => void> = {};
    const self = { addEventListener: (n: string, f: (e: unknown) => void) => { on[n] = f; }, registration: { showNotification: async () => void shown++ }, navigator };
    new Function("self", "caches", "location", src)(self, caches, { origin: "https://c.example" });
    let done: Promise<unknown> = Promise.resolve();
    on.push({ data: { json: () => ({ title: "t", body: "b" }) }, waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
  };
  const nav = { setAppBadge: async (n: number) => void badges.push(n), clearAppBadge: async () => void badges.push(0) };
  await run(nav); await run(nav);
  let closed = 0;
  await clearBadge(caches as never, nav, { getNotifications: async () => [{ close: () => void closed++ }, { close: () => void closed++ }] });
  assert.equal(closed, 2, "알림창의 알림도 닫는다");
  await run(nav);
  assert.deepEqual(badges, [1, 2, 0, 1]);
  await run({}); await run({ setAppBadge: async () => { throw new Error("거부"); } });
  assert.equal(shown, 5);
});

test("개발 서버의 서비스 워커는 저장분을 지우고 스스로 해제한다(옛 CSS가 계속 나오는 것을 막음)", async () => {
  const { GET } = await import("../app/sw.js/route");
  const env = process.env as Record<string, string | undefined>;
  const before = env.NODE_ENV;
  env.NODE_ENV = "development";
  try {
    const res = await GET();
    assert.equal(res.status, 200);
    const handlers: Record<string, (e: unknown) => void> = {};
    const deleted: string[] = [];
    let unregistered = false, done: Promise<unknown> = Promise.resolve();
    const self = { addEventListener: (n: string, f: (e: unknown) => void) => { handlers[n] = f; }, skipWaiting: async () => {}, registration: { unregister: async () => { unregistered = true; } } };
    const caches = { keys: async () => ["church-v1", "church-open", "other-app"], delete: async (k: string) => { deleted.push(k); return true; } };
    new Function("self", "caches", await res.text())(self, caches);
    assert.equal(handlers.fetch, undefined, "파일을 가로채지 않는다");
    handlers.activate({ waitUntil: (p: Promise<unknown>) => { done = p; } });
    await done;
    assert.deepEqual(deleted, ["church-v1"]);
    assert.ok(unregistered);
  } finally { env.NODE_ENV = before; }
});

test("앱 설정 파일(manifest)은 매번 새로 확인한다: 이름을 바꾼 직후 설치해도 옛 이름이 들어가지 않게", () => {
  const src = readFileSync(new URL("../app/manifest.webmanifest/route.ts", import.meta.url), "utf8");
  assert.match(src, /"cache-control": "no-cache"/);
  assert.doesNotMatch(src, /max-age/);
});
