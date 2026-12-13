import { getSite } from "../../src/db/site";
import { fill, parseLegal } from "../../src/legal";

export async function LegalDocument({ text, date }: { text: string; date?: string }) {
  const site = await getSite();
  const blocks = parseLegal(fill(text, { name: site.name, phone: site.contact.phone, address: site.contact.address }));
  return (
    <div className="legal">
      {blocks.map((b, i) => b.type === "h" ? <h2 key={i}>{b.text}</h2> : b.type === "ul" ? <ul key={i}>{b.items.map((t, j) => <li key={j}>{t}</li>)}</ul> : <p key={i}>{b.text}</p>)}
      {date && <p className="stamp">시행일 {date}</p>}
    </div>
  );
}
