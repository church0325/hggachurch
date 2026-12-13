import type { QuickLink } from "../../src/church";
import { ICONS, quickIcon } from "../../src/lib/quick-icon";

export function QuickLinks({ links }: { links: QuickLink[] }) {
  if (links.length === 0) return null;
  return (
    <nav className="quick" aria-label="바로가기" data-edit="setting:quicklinks">
      {links.map((q, i) => (
        <a data-reveal key={q.href + q.label} href={q.href} className="quick-item" style={{ ["--i" as string]: i, ...(q.image ? { backgroundImage: `linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)), url(${q.image})` } : {}) }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[quickIcon(q.label, q.href)] }} />
          <span>{q.label}</span>
        </a>
      ))}
    </nav>
  );
}
