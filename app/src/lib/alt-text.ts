/** 사진 설명(대체 텍스트, alt) 칸 공통: 필수 안내 문구와 칸 알아보기 */
export const ALT_REQUIRED_NOTE = "시각장애인을 돕기 위한 필수 조건입니다.";

/** 칸 이름이 사진 설명인가(alt, imageAlt, bodyImageAlt, logoAlt …) */
export const isAltField = (name: string) => name === "alt" || /[a-z]Alt$/.test(name);

/** 사진 설명을 비웠을 때 오류 문구 */
export const altRequiredError = () => `사진 설명을 입력해 주세요. ${ALT_REQUIRED_NOTE}`;
