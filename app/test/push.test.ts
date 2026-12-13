import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createPublicKey, createVerify, generateKeyPairSync } from "node:crypto";
import { test } from "node:test";
import { b64u, encryptPayload, isPushEndpoint, sendPush, vapidAuthorization } from "../src/lib/webpush";

const require = createRequire(import.meta.url);
const ece = require("http_ece");

function newReceiver() {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = privateKey.export({ format: "jwk" }) as { d: string; x: string; y: string };
  const pub = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]);
  return { jwk, pub, auth: crypto.getRandomValues(new Uint8Array(16)) };
}

test("푸시 암호화: 독립 구현(http_ece)이 풀어서 원문이 같다", async () => {
  const r = newReceiver();
  const msg = JSON.stringify({ title: "주일 예배 안내", body: "이번 주 예배는 11시입니다 ✝", url: "/news" });
  const body = Buffer.from(await encryptPayload(new TextEncoder().encode(msg), { p256dh: r.pub.toString("base64url"), auth: b64u.enc(r.auth) }));
  const crypto2 = require("node:crypto");
  const ecdh = crypto2.createECDH("prime256v1"); ecdh.setPrivateKey(Buffer.from(r.jwk.d, "base64url"));
  const plain = ece.decrypt(body, { version: "aes128gcm", privateKey: ecdh, authSecret: Buffer.from(r.auth).toString("base64url") });
  assert.equal(plain.toString("utf8"), msg);
  assert.ok(body.length <= 4096, "한 레코드(4096바이트) 안");
});

test("푸시 암호화: 고정 키·salt면 결과가 같고, 키가 다르면 풀 수 없다", async () => {
  const r = newReceiver(), other = newReceiver();
  const kp = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = kp.privateKey.export({ format: "jwk" }) as { d: string; x: string; y: string };
  const pub = new Uint8Array(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, "base64url"), Buffer.from(jwk.y, "base64url")]));
  const salt = new Uint8Array(16).fill(7);
  const sub = { p256dh: r.pub.toString("base64url"), auth: b64u.enc(r.auth) };
  const a = await encryptPayload(new TextEncoder().encode("hi"), sub, { senderPrivateJwk: jwk as JsonWebKey, senderPublic: pub, salt });
  const b = await encryptPayload(new TextEncoder().encode("hi"), sub, { senderPrivateJwk: jwk as JsonWebKey, senderPublic: pub, salt });
  assert.deepEqual(a, b);
  const wrong = require("node:crypto").createECDH("prime256v1"); wrong.setPrivateKey(Buffer.from(other.jwk.d, "base64url"));
  assert.throws(() => ece.decrypt(Buffer.from(a), { version: "aes128gcm", privateKey: wrong, authSecret: Buffer.from(r.auth).toString("base64url") }));
  await assert.rejects(encryptPayload(new Uint8Array(1), { p256dh: "AAAA", auth: "AAAA" }), /구독 정보/);
});

test("VAPID: ES256 서명이 공개키로 검증되고 aud·exp·sub가 맞다", async () => {
  const v = newReceiver();
  const now = Date.UTC(2026, 11, 3);
  const h = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", "https://church.example", v.pub.toString("base64url"), v.jwk.d, now);
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(h)!;
  assert.ok(m); assert.equal(m[4], v.pub.toString("base64url"));
  const claims = JSON.parse(Buffer.from(m[2], "base64url").toString());
  assert.deepEqual(claims, { aud: "https://fcm.googleapis.com", exp: Math.floor(now / 1000) + 43200, sub: "https://church.example" });
  const pubKey = createPublicKey({ key: { kty: "EC", crv: "P-256", x: v.jwk.x, y: v.jwk.y }, format: "jwk" });
  const ok = createVerify("SHA256").update(`${m[1]}.${m[2]}`).verify({ key: pubKey, dsaEncoding: "ieee-p1363" }, Buffer.from(m[3], "base64url"));
  assert.ok(ok, "서명 검증");
});

test("구독 주소는 알려진 푸시 서비스의 https만", () => {
  for (const ok of ["https://fcm.googleapis.com/fcm/send/x", "https://updates.push.services.mozilla.com/wpush/v2/x", "https://web.push.apple.com/Q123", "https://wns2-par02p.notify.windows.com/w/?token=x"]) assert.ok(isPushEndpoint(ok), ok);
  for (const bad of ["http://fcm.googleapis.com/x", "https://evil.example/x", "https://fcm.googleapis.com.evil.example/x", "https://127.0.0.1/x", "https://user:pw@fcm.googleapis.com/x", "https://fcm.googleapis.com:8443/x", "javascript:1", 5, null, "https://" + "a".repeat(700) + ".push.apple.com/"]) assert.ok(!isPushEndpoint(bad), String(bad));
});

test("보내기: 헤더·본문 형식, 404/410은 구독 만료로 표시", async () => {
  const r = newReceiver(), v = newReceiver();
  const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: r.pub.toString("base64url"), auth: b64u.enc(r.auth) };
  const vapid = { subject: "https://church.example", publicKey: v.pub.toString("base64url"), privateKey: v.jwk.d };
  const calls: { url: string; init: RequestInit }[] = [];
  const mk = (status: number) => (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(null, { status }); }) as unknown as typeof fetch;
  assert.deepEqual(await sendPush(sub, { title: "t", body: "b" }, vapid, mk(201)), { status: 201, gone: false });
  const h = calls[0].init.headers as Record<string, string>;
  assert.equal(calls[0].url, sub.endpoint); assert.equal(h["content-encoding"], "aes128gcm"); assert.equal(h.ttl, "86400"); assert.match(h.authorization, /^vapid t=/);
  assert.equal((await sendPush(sub, { title: "t", body: "b" }, vapid, mk(410))).gone, true);
  assert.equal((await sendPush(sub, { title: "t", body: "b" }, vapid, mk(404))).gone, true);
  assert.equal((await sendPush(sub, { title: "t", body: "b" }, vapid, mk(500))).gone, false);
});

import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { drizzle } from "drizzle-orm/sqlite-proxy";
import * as schema from "../src/db/schema";
import type { Db } from "../src/content/store";
import { CHUNK, MAX_SUBSCRIPTIONS, recentLogs, saveSubscription, sendChunk, startSend, subscriberCount, validateMessage } from "../src/lib/push-store";

function testDb() {
  const s = new DatabaseSync(":memory:");
  for (const f of ["0000_init.sql", "0001_steep_shocker.sql"]) s.exec(readFileSync(new URL(`../migrations/${f}`, import.meta.url), "utf8").replaceAll("--> statement-breakpoint", ""));
  const run = (q: string, p: unknown[], method: string) => {
    const st = s.prepare(q);
    if (method === "run") { st.run(...(p as any[])); return { rows: [] as any[] }; }
    st.setReturnArrays(true);
    const rows = st.all(...(p as any[])) as any[];
    return { rows: (method === "get" ? rows[0] : rows) as any };
  };
  return drizzle(async (q, p, m) => run(q, p, m), async (qs) => { s.exec("BEGIN"); try { const o = qs.map((x) => run(x.sql, x.params, x.method)); s.exec("COMMIT"); return o; } catch (e) { s.exec("ROLLBACK"); throw e; } }, { schema }) as unknown as Db;
}
const keys = () => { const r = newReceiver(); return { p256dh: r.pub.toString("base64url"), auth: b64u.enc(r.auth) }; };

test("구독 저장: 형식·주소·중복(갱신)·총 개수 제한", async () => {
  const db = testDb();
  const k = keys();
  assert.ok((await saveSubscription(db, { endpoint: "https://fcm.googleapis.com/fcm/send/a", keys: k })).ok);
  assert.ok((await saveSubscription(db, { endpoint: "https://fcm.googleapis.com/fcm/send/a", keys: keys() })).ok, "같은 기기는 갱신");
  assert.equal(await subscriberCount(db), 1);
  assert.ok(!(await saveSubscription(db, { endpoint: "https://evil.example/x", keys: k })).ok);
  assert.ok(!(await saveSubscription(db, { endpoint: "https://fcm.googleapis.com/fcm/send/b", keys: { p256dh: "x", auth: k.auth } })).ok);
  assert.ok(!(await saveSubscription(db, { endpoint: "https://fcm.googleapis.com/fcm/send/b", keys: { p256dh: k.p256dh, auth: "short" } })).ok);
  assert.ok(!(await saveSubscription(db, {})).ok);
  assert.ok(MAX_SUBSCRIPTIONS >= 1000);
});

test("알림 내용 검증: 제목·내용 길이, 이동 주소는 사이트 안 경로만", () => {
  assert.ok(validateMessage({ title: "안내", body: "내용", url: "/news" }).ok);
  assert.ok(validateMessage({ title: "안내", body: "내용" }).ok);
  assert.ok(!validateMessage({ title: "", body: "내용" }).ok);
  assert.ok(!validateMessage({ title: "가".repeat(41), body: "내용" }).ok);
  assert.ok(!validateMessage({ title: "t", body: "가".repeat(121) }).ok);
  for (const url of ["https://evil.example", "//evil.example", "javascript:1", "/a b", "news"]) assert.ok(!validateMessage({ title: "t", body: "b", url }).ok, url);
});

test("보내기: 묶음 단위·한 번씩만·만료(410) 정리·실패 집계", async () => {
  const db = testDb();
  const n = CHUNK + 5; // 두 묶음이 필요
  for (let i = 0; i < n; i++) await saveSubscription(db, { endpoint: `https://fcm.googleapis.com/fcm/send/${i}`, keys: keys() });
  const v = newReceiver();
  const vapid = { subject: "https://church.example", publicKey: v.pub.toString("base64url"), privateKey: v.jwk.d };
  const seen: string[] = [];
  const fakeFetch = (async (url: string) => { seen.push(url); const i = Number(url.split("/").pop()); return new Response(null, { status: i === 3 ? 410 : i === 4 ? 500 : 201 }); }) as unknown as typeof fetch;
  const { id, total } = await startSend(db, { title: "t", body: "b" }, "u1");
  assert.equal(total, n);
  const a = await sendChunk(db, id, vapid, fakeFetch);
  assert.equal(a!.done, false); assert.equal(seen.length, CHUNK);
  const b = await sendChunk(db, id, vapid, fakeFetch);
  assert.equal(b!.done, true); assert.equal(seen.length, n);
  assert.equal(new Set(seen).size, n, "같은 기기에 두 번 보내지 않는다");
  assert.deepEqual([b!.sent, b!.failed, b!.removed], [n - 2, 1, 1]);
  assert.equal(await subscriberCount(db), n - 1, "410은 지워진다");
  const c = await sendChunk(db, id, vapid, fakeFetch);
  assert.equal(c!.done, true); assert.equal(seen.length, n, "끝난 알림은 다시 보내지 않는다");
  assert.equal((await recentLogs(db)).length, 1);
  const empty = await startSend(testDb(), { title: "t", body: "b" }, "u1");
  assert.equal(empty.total, 0);
});

test("알림 불가 안내: 아이폰 브라우저 / 아이폰 앱 / 그 밖을 구분한다", async () => {
  const { unsupportedHelp } = await import("../src/lib/push-support");
  const base = { sw: true, push: false, notification: false };
  assert.match(unsupportedHelp({ ...base, ios: true, standalone: false }).text, /홈 화면에 추가/);
  assert.match(unsupportedHelp({ ...base, ios: true, standalone: true }).text, /앱으로 열렸지만/);
  assert.match(unsupportedHelp({ ...base, ios: false, standalone: false }).text, /Chrome/);
  assert.match(unsupportedHelp({ ...base, ios: true, standalone: true }).diag, /앱으로 열림 예 · 서비스워커 예 · 푸시 아니오/);
});
