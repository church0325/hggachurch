import { PageShell } from "../../components/site/page-template";
import { LegalDocument } from "../../components/site/legal-document";
import { getSetting } from "../../src/db/content";
import { TERMS_TEMPLATE } from "../../src/legal";

export const dynamic = "force-dynamic";
export const metadata = { title: "이용약관" };

export default async function Page() {
  const [custom, date] = await Promise.all([getSetting<string>("legal:terms"), getSetting<string>("legalDate")]);
  return (
    <PageShell title="이용약관" pathname="/terms">
      <LegalDocument text={custom ?? TERMS_TEMPLATE} date={date} />
    </PageShell>
  );
}
