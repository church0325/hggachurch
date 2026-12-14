/** 상단 바 오른쪽의 노회·총회. 바깥 사이트(노회: 남경기노회, 총회: 대한예수교장로회총회)를 새 창으로 연다. 이 사이트에는 서식 게시판이 없다 */
export type GovUrls = { presbytery?: string; assembly?: string };
export const GOV_LINKS: { label: string; key: keyof GovUrls; fallback?: string; external: true; tip: string }[] = [
  { label: "노회", key: "presbytery", fallback: "https://남경기노회.kr", external: true, tip: "노회 사이트로 이동합니다" },
  { label: "총회", key: "assembly", fallback: "https://gapck.org", external: true, tip: "대한예수교장로회총회로 이동합니다" },
];
/** 노회·총회 모두 관리자가 주소를 바꾸지 않으면 기본 주소를 쓴다(항상 새 창으로 연다) */
export const govLinks = (u: GovUrls) => GOV_LINKS.flatMap((l) => { const href = u[l.key] || l.fallback; return href ? [{ label: l.label, href, external: l.external, tip: l.tip }] : []; });
