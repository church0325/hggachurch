/** 상단 바 오른쪽의 노회·총회. 둘 다 관리자가 입력한 바깥 주소를 새 창으로 연다(서식 게시판 없음) */
export type GovUrls = { presbytery?: string; assembly?: string };
export const GOV_LINKS: { label: string; key: keyof GovUrls; fallback?: string; external: true; tip: string }[] = [
  { label: "노회", key: "presbytery", external: true, tip: "노회 사이트로 이동합니다" },
  { label: "총회", key: "assembly", fallback: "https://gapck.org", external: true, tip: "대한예수교장로회총회로 이동합니다" },
];
/** 주소가 있는 항목만(노회는 주소를 넣어야 보인다, 총회는 비우면 기본 주소) */
export const govLinks = (u: GovUrls) => GOV_LINKS.flatMap((l) => { const href = u[l.key] || l.fallback; return href ? [{ label: l.label, href, external: l.external, tip: l.tip }] : []; });
