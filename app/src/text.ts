/** 빈 줄로 나뉜 글을 문단 배열로 */
export const paragraphs = (text?: string) => (text ?? "").split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);

/** 지도 임베드는 구글 지도 공식 임베드 주소만 허용(임의 주소를 iframe에 넣지 않는다) */
export const safeMapEmbed = (url?: string) => (url && /^https:\/\/www\.google\.com\/maps\/embed\?/.test(url) ? url : null);

/**
 * 약도 지도 주소. 구글 "지도 퍼가기" 주소(공식 임베드)를 넣었으면 그것을, 없으면 교회 주소로 만든다
 * (우편번호는 검색을 방해해 뺀다). 주소는 인코딩해 넣고, 허용 목록 밖의 주소는 쓰지 않는다.
 */
export const mapEmbedUrl = (address?: string, override?: string): string | null => {
  const embed = safeMapEmbed(override);
  if (embed) return embed;
  const q = address?.trim().replace(/^\(?\d{5}\)?\s*/, "").trim();
  return q ? `https://www.google.com/maps?q=${encodeURIComponent(q)}&output=embed&hl=ko` : null;
};

/** 연도 문자열 → 연대 라벨(예: "1939" → "1930s") */
export const decadeOf = (year: string) => { const y = parseInt(year, 10); return Number.isFinite(y) ? `${Math.floor(y / 10) * 10}s` : "기타"; };
