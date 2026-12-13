import { redirect } from "next/navigation";
import { getCurrentUser } from "../../../src/lib/auth/session";
import { AdminHead } from "../../../components/admin/admin-head";
import { BackupPanel } from "../../../components/admin/backup-panel";

export const dynamic = "force-dynamic";
export const metadata = { title: "백업 내려받기" };

export default async function BackupPage() {
  const u = await getCurrentUser();
  if (!u) redirect("/admin/login");
  if (u.mustChangePin) redirect("/admin/change-pin");
  return (
    <main id="main" className="adm">
      <AdminHead back={[{ href: "/admin", label: "← 관리자 홈" }]} title="백업 내려받기" />
      <div className="adm-card adm-note">
      <p>글·설정·사진을 압축 파일로 받아 보관합니다. 사고가 났을 때 개발자가 이 파일로 사이트를 되살립니다. <strong>컴퓨터에서 받으시기를 권합니다.</strong></p>
      <p className="muted">파일에는 교인의 이름과 사진이 들어 있을 수 있습니다. 다른 사람이 볼 수 없는 곳에 보관해 주세요. 관리자 번호와 알림 신청 정보는 담지 않습니다.</p>
      <p className="muted">받은 파일은 압축을 풀지 말고 <strong>.zip 그대로</strong> 보관해 주세요. 맥의 Safari는 자동으로 풀 수 있으니, Safari 설정의 “안전한 파일 열기”를 끄거나 Chrome에서 받으세요.</p>
      </div>
      <BackupPanel />
    </main>
  );
}
