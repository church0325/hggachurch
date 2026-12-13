/** 색 띠의 대메뉴 영문 이름 기본값. 교회마다 "색 띠" 패널에서 바꿀 수 있고, 비우면 이 값이 보인다 */
const ENGLISH: Record<string, string> = {
  about: "Who We Are",
  sermon: "Sharing the Word",
  worship: "Join Worship",
  fellowship: "Life Together",
  mission: "Serve & Share",
  community: "News & Notes",
  presbytery: "Presbytery",
};

export const bannerEnglish = (menuId: string, custom?: string): string | undefined => custom?.trim() || ENGLISH[menuId];
