"use client";
import { useEffect, useState } from "react";
import { unsupportedHelp } from "../../src/lib/push-support";
import { resyncSubscription } from "../../src/lib/push-resync";

type State = "checking" | "unsupported" | "denied" | "off" | "on" | "busy";
const toKey = (b64: string) => { const t = b64.replace(/-/g, "+").replace(/_/g, "/"); const bin = atob(t + "=".repeat((4 - (t.length % 4)) % 4)); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); };

/** 바닥글의 "교회 소식 알림 받기". 아이폰은 홈 화면에 추가한 앱에서만 알림을 받을 수 있다 */
export function PushToggle({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<State>("checking");
  const [msg, setMsg] = useState<string | null>(null);
  const [help, setHelp] = useState<{ text: string; diag: string } | null>(null);

  useEffect(() => {
    // 아이패드는 UA가 Mac으로 나오므로 터치 여부를 함께 본다
    const nav = navigator as Navigator & { standalone?: boolean };
    const env = {
      ios: /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1),
      standalone: nav.standalone === true || window.matchMedia("(display-mode: standalone)").matches,
      sw: "serviceWorker" in navigator, push: "PushManager" in window, notification: "Notification" in window,
    };
    setHelp(unsupportedHelp(env));
    (async () => {
      if (!env.sw || !env.push || !env.notification) return setState("unsupported");
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const current = await reg?.pushManager.getSubscription();
      setState(current ? "on" : "off");
      if (Notification.permission === "granted") resyncSubscription(current, fetch.bind(window), sessionStorage).catch(() => {});
    })().catch(() => setState("unsupported"));
  }, []);

  const on = async () => {
    setState("busy"); setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
      await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey) as BufferSource });
      const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      const j = (await res.json().catch(() => null)) as { ok?: boolean; message?: string } | null;
      if (!res.ok || !j?.ok) { await sub.unsubscribe(); throw new Error(j?.message ?? "알림 신청에 실패했습니다."); }
      setState("on"); setMsg("알림을 켰습니다.");
    } catch (e) { setState("off"); setMsg(e instanceof Error ? e.message : "알림을 켜지 못했습니다."); }
  };
  const off = async () => {
    setState("busy"); setMsg(null);
    try {
      const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
      if (sub) { await fetch("/api/push/subscribe", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }); await sub.unsubscribe(); }
      setState("off"); setMsg("알림을 껐습니다.");
    } catch { setState("on"); setMsg("알림을 끄지 못했습니다. 잠시 뒤 다시 시도해 주세요."); }
  };

  if (state === "checking") return null;
  return (
    <div className="push-toggle">
      {state === "unsupported" && help && <><p className="f-small">{help.text}</p><p className="f-small f-diag">{help.diag}</p></>}
      {state === "denied" && <p className="f-small">알림이 차단되어 있습니다. 브라우저 설정에서 이 사이트의 알림을 허용해 주세요.</p>}
      {(state === "off" || state === "busy") && <button type="button" className="btn" onClick={on} disabled={state === "busy"}>🔔 교회 소식 알림 받기</button>}
      {state === "on" && <button type="button" className="btn" onClick={off}>🔕 알림 끄기</button>}
      <p className="f-small" role="status">{msg}</p>
    </div>
  );
}
