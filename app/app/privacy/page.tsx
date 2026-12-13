import { PageShell } from "../../components/site/page-template";
import { LegalDocument } from "../../components/site/legal-document";
import { getSetting } from "../../src/db/content";
import { PRIVACY_TEMPLATE } from "../../src/legal";

export const dynamic = "force-dynamic";
export const metadata = { title: "개인정보처리방침" };

export default async function Page() {
  const [custom, date] = await Promise.all([getSetting<string>("legal:privacy"), getSetting<string>("legalDate")]);
  return (
    <PageShell title="개인정보처리방침" pathname="/privacy">
      <LegalDocument text={custom ?? PRIVACY_TEMPLATE} date={date} />
    </PageShell>
  );
}
