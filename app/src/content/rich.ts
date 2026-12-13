/**
 * 서식 글(굵게·링크·문단)을 화면용 조각으로 나눈다. HTML을 저장하지도 읽지도 않는다.
 * 문단 = 빈 줄로 구분, 문단 안의 한 줄 바꿈 = 줄 바꿈, **굵게**, [글자](주소)
 */
import { LINK_OK } from "./validate";

export type Inline = { t: "text"; v: string } | { t: "b"; v: string } | { t: "a"; v: string; href: string } | { t: "br" };

const TOKEN = /\*\*([^*\n]+?)\*\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  src.split("\n").forEach((line, li) => {
    if (li > 0) out.push({ t: "br" });
    let last = 0;
    for (const m of line.matchAll(TOKEN)) {
      if (m.index! > last) out.push({ t: "text", v: line.slice(last, m.index) });
      if (m[1] !== undefined) out.push({ t: "b", v: m[1] });
      else if (LINK_OK.test(m[3])) out.push({ t: "a", v: m[2], href: m[3] });
      else out.push({ t: "text", v: m[0] }); // 허용되지 않는 주소는 링크로 만들지 않고 글자 그대로
      last = m.index! + m[0].length;
    }
    if (last < line.length) out.push({ t: "text", v: line.slice(last) });
  });
  return out;
}

export function parseRich(src: string | undefined): Inline[][] {
  if (!src) return [];
  return src.replace(/\r\n?/g, "\n").trim().split(/\n{2,}/).map((p) => p.trim()).filter(Boolean).map(parseInline);
}
