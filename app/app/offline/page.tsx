import { notFound } from "next/navigation";
import { featureOn } from "../../src/church";
import { PageShell } from "../../components/site/page-template";

export const dynamic = "force-dynamic";
export const metadata = { title: "연결 없음", robots: { index: false } };

/** 인터넷이 끊겼을 때 서비스 워커가 보여 주는 안내 화면 */
export default function Offline() {
  if (!featureOn("pwa") && !featureOn("push")) notFound(); // 옵션이 모두 꺼진 교회에는 없는 페이지
  return (
    <PageShell title="인터넷에 연결되어 있지 않습니다" pathname="/offline">
      <p>연결이 되면 다시 열립니다. 와이파이나 데이터 연결을 확인한 뒤 아래 버튼을 눌러 주세요.</p>
      <p><a className="btn" href="/">처음 화면으로</a></p>
    </PageShell>
  );
}
