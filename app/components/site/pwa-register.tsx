"use client";
import { useEffect } from "react";
import { clearBadge, safePath, takePending } from "../../src/lib/pending-open";

/** 앱 설치·알림 옵션이 켜진 교회에서만 서비스 워커를 등록한다. 관리자 화면에서는 등록하지 않는다 */
export function PwaRegister() {
  useEffect(() => {
    // 개발 서버에서는 등록하지 않는다(개발 중 파일이 옛 것으로 굳는 것을 막음)
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || location.pathname.startsWith("/admin")) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* 지원하지 않거나 http면 조용히 건너뜀 */ });

    // 알림을 눌러 들어온 경우 그 화면으로 이동
    const go = (path: string | null) => { if (path && path !== location.pathname + location.search) location.assign(path); };
    const check = () => { if (document.visibilityState === "visible" && "caches" in window) takePending(caches).then(go).catch(() => {}); };
    // 앱이 먼저 보이고 알림 처리가 뒤따르는 기기가 있어 잠깐 뒤에도 다시 확인
    const timers: ReturnType<typeof setTimeout>[] = [];
    // 앱을 열어 보면 아이콘 숫자를 지운다
    const seen = () => {
      if (document.visibilityState !== "visible" || !("caches" in window)) return;
      navigator.serviceWorker.getRegistration().then((reg) => clearBadge(caches, navigator, reg)).catch(() => {});
    };
    const checkSoon = () => { seen(); check(); timers.push(setTimeout(check, 600), setTimeout(check, 1800)); };
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type !== "open") return;
      if ("caches" in window) takePending(caches).catch(() => {});
      go(safePath(e.data.path));
    };
    checkSoon();
    document.addEventListener("visibilitychange", checkSoon);
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => {
      timers.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", checkSoon);
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, []);
  return null;
}
