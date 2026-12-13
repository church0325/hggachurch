/**
 * 웹 푸시 보내기(Workers의 WebCrypto만 사용, 외부 라이브러리 없음).
 * 암호화: RFC 8291(aes128gcm), 발신자 증명: RFC 8292(VAPID, ES256 JWT).
 * 시험(test/push.test.ts)은 독립 구현(web-push 패키지)으로 풀어서 검증한다.
 */
const enc = new TextEncoder();

export const b64u = {
  enc: (b: Uint8Array) => { let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); },
  dec: (s: string) => { const t = s.replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); },
};
const cat = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of a) { o.set(x, p); p += x.length; } return o; };
const buf = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", buf(ikm), "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: buf(salt), info: buf(info) }, key, bytes * 8));
}

/** 구독자(브라우저)가 준 공개키·인증값으로 내용을 암호화한다. 시험을 위해 발신자 임시 키·salt를 주입할 수 있다 */
export async function encryptPayload(
  payload: Uint8Array, sub: { p256dh: string; auth: string },
  inject?: { senderPrivateJwk?: JsonWebKey; senderPublic?: Uint8Array; salt?: Uint8Array },
): Promise<Uint8Array> {
  const uaPublic = b64u.dec(sub.p256dh), authSecret = b64u.dec(sub.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4 || authSecret.length !== 16) throw new Error("구독 정보가 올바르지 않습니다.");
  let asPriv: CryptoKey, asPublic: Uint8Array;
  if (inject?.senderPrivateJwk && inject.senderPublic) {
    asPriv = await crypto.subtle.importKey("jwk", inject.senderPrivateJwk, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"]);
    asPublic = inject.senderPublic;
  } else {
    const kp = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    asPriv = kp.privateKey; asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  }
  const uaKey = await crypto.subtle.importKey("raw", buf(uaPublic), { name: "ECDH", namedCurve: "P-256" }, false, []);
  const ecdh = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, asPriv, 256));
  const salt = inject?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const ikm = await hkdf(authSecret, ecdh, cat(enc.encode("WebPush: info\0"), uaPublic, asPublic), 32);
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const padded = cat(payload, new Uint8Array([2])); // 마지막 레코드 구분자 0x02
  const key = await crypto.subtle.importKey("raw", buf(cek), "AES-GCM", false, ["encrypt"]);
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: buf(nonce) }, key, buf(padded)));
  const rs = new Uint8Array([0, 0, 0x10, 0]); // 레코드 크기 4096
  return cat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

/** VAPID 인증 헤더 값. endpoint의 origin이 aud가 된다. exp는 12시간 */
export async function vapidAuthorization(endpoint: string, subject: string, publicKey: string, privateKey: string, now = Date.now()): Promise<string> {
  const pub = b64u.dec(publicKey);
  const jwk: JsonWebKey = { kty: "EC", crv: "P-256", d: privateKey, x: b64u.enc(pub.slice(1, 33)), y: b64u.enc(pub.slice(33, 65)) };
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const head = b64u.enc(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = b64u.enc(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(`${head}.${claims}`)));
  return `vapid t=${head}.${claims}.${b64u.enc(sig)}, k=${publicKey}`;
}

/** 구독 주소로 받아들이는 푸시 서비스(서버가 아무 주소로나 요청을 보내지 않도록 제한) */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)notify\.windows\.com$/, /(^|\.)push\.services\.mozilla\.com$/];
export function isPushEndpoint(endpoint: unknown): endpoint is string {
  if (typeof endpoint !== "string" || endpoint.length > 600) return false;
  try { const u = new URL(endpoint); return u.protocol === "https:" && !u.username && !u.password && !u.port && PUSH_HOSTS.some((r) => r.test(u.hostname)); } catch { return false; }
}

export type PushResult = { status: number; gone: boolean };

/** 알림 1건 보내기. 404/410이면 구독이 사라진 것(gone) */
export async function sendPush(sub: { endpoint: string; p256dh: string; auth: string }, message: { title: string; body: string; url?: string },
  vapid: { subject: string; publicKey: string; privateKey: string }, fetchImpl: typeof fetch = fetch): Promise<PushResult> {
  const body = await encryptPayload(enc.encode(JSON.stringify(message)), sub);
  const res = await fetchImpl(sub.endpoint, {
    method: "POST",
    headers: { authorization: await vapidAuthorization(sub.endpoint, vapid.subject, vapid.publicKey, vapid.privateKey), "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: "86400", urgency: "high" },
    body: buf(body),
  });
  return { status: res.status, gone: res.status === 404 || res.status === 410 };
}
