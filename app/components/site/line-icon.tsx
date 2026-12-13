import { ICONS, type IconName } from "../../src/lib/quick-icon";

/** Lucide 선 아이콘(글자 크기를 따라감). 장식이라 화면 읽기에서는 숨긴다 */
export function LineIcon({ name }: { name: IconName }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
}
