/** 온라인 헌금 화면의 글. 저장한 적 없는 칸은 기본 문구가 보이고, 일부러 비운 칸(빈 글)은 그 자리를 숨긴다 */
export type OfferingAccount = { purpose?: string; bank: string; number: string; holder: string };
export type Offering = {
  heading?: string; intro?: string; accounts?: OfferingAccount[];
  depositTitle?: string; depositText?: string;
  contactTitle?: string; contactText?: string; contactRole?: string; contactPhone?: string;
  pillar1?: string; pillar2?: string; pillar3?: string; pillar4?: string; verse?: string;
};

export const OFFERING_DEFAULTS = {
  heading: "온라인 헌금 안내",
  intro: "교회에 오셔서 헌금하기 어려우신 성도들의 편의를 위해 아래와 같이 온라인 헌금 창구를 마련하였습니다.",
  depositTitle: "입금내역 전달 방법",
  depositText: "입금 시 송금자명에 이름+헌금 종류를 기재해 주세요.\n예) 홍길동감사, 홍길동십일조",
  contactTitle: "헌금·재정 문의",
  contactText: "헌금이나 재정부 관련 문의가 있으신 분은\n아래 번호로 연락 주세요.",
  contactRole: "사무간사",
  pillar1: "주님의 사랑을 나눕니다",
  pillar2: "감사와 헌신을 드립니다",
  pillar3: "믿음과 섬김의 온라인 헌금",
  pillar4: "교회를 세우는 동역에 함께합니다",
  verse: "각각 그 마음에 정한 대로 할 것이요 인색함으로나 억지로 하지 말지니 하나님은 즐거이 내는 자를 사랑하시느니라 (고린도후서 9:7)",
} as const;

type TextKey = keyof typeof OFFERING_DEFAULTS;

/** 저장값 + 기본 문구. 값이 없으면(undefined) 기본 문구, 빈 글이면 빈 글 그대로(= 숨김) */
export function resolveOffering(o: Offering | undefined) {
  const t = (k: TextKey) => (typeof o?.[k] === "string" ? (o[k] as string).trim() : OFFERING_DEFAULTS[k]);
  return {
    heading: t("heading"), intro: t("intro"),
    depositTitle: t("depositTitle"), depositText: t("depositText"),
    contactTitle: t("contactTitle"), contactText: t("contactText"), contactRole: t("contactRole"),
    contactPhone: (o?.contactPhone ?? "").trim(),
    pillars: (["pillar1", "pillar2", "pillar3", "pillar4"] as const).map((k) => t(k)),
    verse: t("verse"),
    accounts: (o?.accounts ?? []).filter((a) => a?.bank && a?.number),
  };
}

/** 복사 줄에 보일 글: "수협 1010-1641-5712 (예금주)" */
export const accountLine = (a: OfferingAccount) => `${a.bank} ${a.number}${a.holder ? ` (${a.holder})` : ""}`;
