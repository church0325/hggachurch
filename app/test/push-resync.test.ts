import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { resyncSubscription } from "../src/lib/push-resync";

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };
const sub = { toJSON: () => ({ endpoint: "https://push.example/x", keys: {} }) };

test("앱을 열 때 이 기기의 구독을 서버에 다시 알린다(한 번만)", async () => {
  const calls: { url: string; body: string; method?: string }[] = [];
  const post = (async (url: string, init: RequestInit) => { calls.push({ url, body: String(init.body), method: init.method }); return { ok: true }; }) as unknown as typeof fetch;
  const seen = store();
  assert.equal(await resyncSubscription(sub, post, seen), true);
  assert.equal(await resyncSubscription(sub, post, seen), false);
  assert.deepEqual(calls, [{ url: "/api/push/subscribe", method: "POST", body: JSON.stringify(sub.toJSON()) }]);
});

test("구독이 없으면 보내지 않고, 실패하면 다음에 다시 시도한다", async () => {
  let n = 0;
  const fail = (async () => { n++; return { ok: false }; }) as unknown as typeof fetch;
  const seen = store();
  assert.equal(await resyncSubscription(null, fail, seen), false);
  assert.equal(await resyncSubscription(sub, fail, seen), false);
  assert.equal(await resyncSubscription(sub, fail, seen), false);
  assert.equal(n, 2);
});

test("알림 허용 상태에서 구독이 있을 때만 알림 단추가 다시 등록한다", () => {
  const src = readFileSync(new URL("../components/site/push-toggle.tsx", import.meta.url), "utf8");
  assert.match(src, /Notification\.permission === "granted"[^\n]*resyncSubscription\(/);
});
