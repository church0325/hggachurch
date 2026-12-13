import { notFound, redirect } from "next/navigation";
import { featureOn } from "../../../src/church";
import { getDb, getEnv } from "../../../src/db/client";
import type { Db } from "../../../src/content/store";
import { getCurrentUser } from "../../../src/lib/auth/session";
import { recentLogs, subscriberCount } from "../../../src/lib/push-store";
import { AdminHead } from "../../../components/admin/admin-head";
import { PushForm } from "../../../components/admin/push-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "알림 보내기" };

export default async function PushAdmin() {
  const u = await getCurrentUser();
  if (!u) redirect("/admin/login");
  if (u.mustChangePin) redirect("/admin/change-pin");
  if (!featureOn("push")) notFound();
  const db = (await getDb()) as unknown as Db;
  const [n, logs, env] = await Promise.all([subscriberCount(db), recentLogs(db), getEnv()]);
  return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: "/admin", label: "← 관리자 홈" }]} title="알림 보내기" />
      {!env.VAPID_PRIVATE_KEY && <p className="eu-err" role="alert">알림 키가 아직 등록되지 않았습니다. 배포를 한 번 하면 자동으로 만들어집니다.</p>}
      <p className="muted">방문자가 사이트 아래쪽의 “알림 받기”를 눌러 신청한 기기에만 보냅니다. 아이폰은 홈 화면에 추가한 앱에서만 받을 수 있습니다.</p>
      <div className="adm-card"><PushForm subscribers={n} /></div>
      <h2>보낸 기록</h2>
      {logs.length === 0 ? <div className="adm-card adm-empty">아직 보낸 알림이 없습니다.</div> : (
        <ul className="adm-list">
          {logs.map((l) => (
            <li key={l.id}><div className="adm-item"><strong>{l.title}</strong><span>{new Date(l.createdAt).toLocaleString("ko-KR")} · 성공 {l.sent} / 실패 {l.failed} / 정리 {l.removed}{l.done ? "" : " · 중단됨"}</span></div></li>
          ))}
        </ul>
      )}
    </main>
  );
}
