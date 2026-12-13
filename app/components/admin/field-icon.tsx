/** 수정 패널 항목 이름 앞의 선 아이콘(24칸, 얇은 선). 장식이라 화면 낭독기에서는 읽지 않는다 */
import type { FieldDef } from "../../src/content/types";

const P = {
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/>',
  images: '<rect x="7" y="3" width="14" height="14" rx="2.5"/><path d="M17 21H5.5A2.5 2.5 0 0 1 3 18.5V8"/><path d="m21 13-3.5-3.5L10 17"/>',
  video: '<rect x="2" y="6" width="14" height="12" rx="2.5"/><path d="m16 10.5 6-3.5v10l-6-3.5"/>',
  youtube: '<rect x="2" y="5" width="20" height="14" rx="4.5"/><path d="m10 9 5 3-5 3z"/>',
  text: '<path d="M5 7V5h14v2"/><path d="M12 5v14"/><path d="M9 19h6"/>',
  paragraph: '<path d="M4 6h16"/><path d="M4 10h16"/><path d="M4 14h10"/><path d="M4 18h7"/>',
  list: '<path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><path d="M4 6h.01"/><path d="M4 12h.01"/><path d="M4 18h.01"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M3 10h18"/><path d="M3 15h18"/><path d="M9 4v16"/>',
  color: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-1.8 0-.5-.2-.9-.5-1.2s-.5-.7-.5-1.2c0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4c0-4-4-8-9-8z"/><path d="M7.5 11h.01"/><path d="M10 7.5h.01"/><path d="M14.5 7.5h.01"/>',
  toggle: '<rect x="2" y="7" width="20" height="10" rx="5"/><circle cx="16" cy="12" r="2.5"/>',
  select: '<path d="m7 10 5-5 5 5"/><path d="m7 14 5 5 5-5"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  pin: '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  quote: '<path d="M9 8H6a2 2 0 0 0-2 2v3h5v-3z"/><path d="M4 13c0 3 1 4 3 5"/><path d="M20 8h-3a2 2 0 0 0-2 2v3h5v-3z"/><path d="M15 13c0 3 1 4 3 5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18"/><path d="M8 3v4"/><path d="M16 3v4"/>',
} as const;
type Name = keyof typeof P;

/** 이름이 말해 주는 칸은 이름으로, 나머지는 칸 종류로 아이콘을 고른다 */
type L = { name?: string; type?: FieldDef["type"]; label: string; accent?: boolean };
export function iconFor(f: Omit<L, "label">): Name {
  const n = f.name ?? "";
  if (n === "youtube") return "youtube";
  if (f.type === "video") return "video";
  if (/^(phone|contactPhone|tel|fax)$/i.test(n)) return "phone";
  if (/^(address|mapEmbed)$/.test(n)) return "pin";
  if (/^(url|link|href|band|email)$/i.test(n)) return "link";
  if (/^(verse|verseRef)$/.test(n)) return "quote";
  if (/^(name|role|contactRole)$/.test(n)) return "user";
  if (/^(date|year|founded)$/.test(n)) return "calendar";
  switch (f.type) {
    case "image": return "image";
    case "photos": return "images";
    case "textarea": case "richtext": return "paragraph";
    case "lines": return "list";
    case "table": return "table";
    case "color": return "color";
    case "toggle": return "toggle";
    case "select": return "select";
    case "rows": return "layers";
    default: return "text";
  }
}

export function FieldLabel({ f }: { f: L }) {
  return (
    <>
      <svg className="eu-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: P[iconFor(f)] }} />
      {f.accent ? <span className="eu-accent">{f.label}</span> : f.label}
    </>
  );
}
