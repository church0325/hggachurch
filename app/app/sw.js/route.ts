import { featureOn } from "../../src/church";
import { BADGE_KEY, PENDING_CACHE, PENDING_KEY } from "../../src/lib/pending-open";

export const dynamic = "force-static";

/**
 * 서비스 워커. 페이지를 저장해 두고 보여 주지 않는다(최신 글·편집 내용이 옛 화면으로 굳는 사고 방지).
 * 하는 일: ① 연결이 끊겼을 때 안내 화면 보여 주기 ② 바뀌지 않는 파일(글꼴·스크립트) 저장 ③ (푸시 옵션) 알림 받기
 */
const SW = (push: boolean) => `const V = "church-v2";
const OFFLINE = "/offline";
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then((c) => c.add(new Request(OFFLINE, { cache: "reload" }))).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V && k !== "${PENDING_CACHE}").map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || u.pathname.startsWith("/admin") || u.pathname.startsWith("/api/")) return;
  if (r.mode === "navigate") { e.respondWith(fetch(r).catch(() => caches.match(OFFLINE))); return; }
  if (u.pathname.startsWith("/_next/static/") || u.pathname.startsWith("/fonts/")) {
    e.respondWith(caches.open(V).then(async (c) => { const hit = await c.match(r); if (hit) return hit; const res = await fetch(r); if (res.ok) c.put(r, res.clone()); return res; }));
  }
});
${push ? `self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { title: "알림", body: e.data ? e.data.text() : "" }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || "알림", { body: d.body || "", icon: "/icons/192.png", data: { url: d.url || "/" } });
    // 아이콘 숫자: 안드로이드는 스스로 붙이지만 아이폰 홈 화면 앱은 직접 지정해야 한다. 실패해도 알림은 이미 떠 있다
    try {
      const c = await caches.open("${PENDING_CACHE}");
      const hit = await c.match("${BADGE_KEY}");
      const n = (hit ? Number(await hit.text()) || 0 : 0) + 1;
      await c.put("${BADGE_KEY}", new Response(String(n)));
      if (self.navigator.setAppBadge) await self.navigator.setAppBadge(n);
    } catch {}
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/", location.origin);
  const path = url.origin === location.origin ? url.pathname + url.search + url.hash : "/";
  e.waitUntil((async () => {
    // 아이폰은 아래의 이동 요청을 무시할 수 있어, 열린 화면이 읽어 갈 수 있게 먼저 적어 둔다
    const c = await caches.open("${PENDING_CACHE}");
    await c.put("${PENDING_KEY}", new Response(JSON.stringify({ path, at: Date.now() })));
    const ws = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const w = ws[0];
    if (!w) return self.clients.openWindow(path);
    w.postMessage({ type: "open", path });
    if ("focus" in w) await w.focus().catch(() => {});
  })());
});` : ""}
`;

/**
 * 개발 서버용. 같은 주소(localhost)에 남은 서비스 워커는 이름이 같은 CSS·스크립트를 옛 것으로 계속 돌려주므로,
 * 브라우저가 이 파일을 새로 받으면 저장분을 지우고 스스로 해제한다. 파일은 가로채지 않는다.
 */
const DEV_SW = `self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("church-v")).map((k) => caches.delete(k)))).then(() => self.registration.unregister())); });
`;

export async function GET() {
  if (!featureOn("pwa") && !featureOn("push")) return new Response("Not found", { status: 404 });
  const body = process.env.NODE_ENV === "development" ? DEV_SW : SW(featureOn("push"));
  return new Response(body, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-cache", "service-worker-allowed": "/" } });
}
