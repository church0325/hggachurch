import { INTRO_DEFAULT_ITEMS, INTRO_DEFAULT_VERSE, INTRO_DEFAULT_VERSE_REF } from "../lib/intro";
import { OFFERING_DEFAULTS } from "../lib/offering";
import { digitsOnly } from "../lib/phone";
import { POSTER_ICONS } from "../lib/poster";
import { CATEGORY_GROUP_IDS, EDITABLE_GROUP_IDS, isCategoryGroup, itemsFromChildren, SUBPAGE_GROUP_IDS, subpagesKey } from "../lib/subpages";
import { church, infoHref, infoSlug, visibleMenus, visibleQuickLinks } from "../church";
import { bannerEnglish } from "../lib/banner";
import { defaultGreeting } from "../lib/greeting-default";
import { type ContentDef, type FieldDef, contentKeyOf } from "./types";

/**
 * 편집 가능한 항목 전체 목록. 서버는 여기 없는 키로 오는 요청을 거절한다.
 * M4-1: 인사말(설정)과 교역자(목록)로 두 저장 방식을 확인. 나머지 페이지는 M4-4에서 등록.
 */
const SLOT: FieldDef[] = [
  { name: "name", label: "이름", type: "text", max: 40, required: true },
  { name: "time", label: "시간", type: "text", max: 60 },
  { name: "place", label: "장소", type: "text", max: 40 },
];

/**
 * 한 번도 저장한 적 없을 때 교회 기본 정보 패널에 보일 값 = 지금 화면에 쓰이는 설정 파일 값.
 * 비워 두면 필수인 교회 이름 때문에 다른 칸 하나만 고쳐도 저장되지 않는다. 입력 규칙에 안 맞는 값은 뺀다.
 */
const siteFallback = Object.fromEntries(
  Object.entries({
    name: church.name,
    tagline: church.tagline,
    phone: digitsOnly(church.contact?.phone),
    address: church.contact?.address,
    fax: digitsOnly(church.contact?.fax),
    email: /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(church.contact?.email ?? "") ? church.contact?.email : undefined,
    youtube: church.links?.youtube?.startsWith("https://") ? church.links.youtube : undefined,
    band: church.links?.band?.startsWith("https://") ? church.links.band : undefined,
    founded: /^[0-9]{4}(-[0-9]{2}-[0-9]{2})?$/.test(church.founded ?? "") ? church.founded : undefined,
  }).filter(([, v]) => v),
);

/** 하위 메뉴(부서)를 관리자가 추가·수정·삭제하는 묶음(공동체). 한 번도 저장하지 않았으면 설정 파일의 하위 메뉴가 그대로 채워진다 */
const subpageDefs: ContentDef[] = visibleMenus()
  .filter((m) => SUBPAGE_GROUP_IDS.includes(m.id))
  .map((m) => ({
    key: `setting:${subpagesKey(m.id)}`,
    label: isCategoryGroup(m.id) ? `예배 구분 추가(${m.label})` : `부서 추가(${m.label})`,
    pagePath: isCategoryGroup(m.id) ? `/${m.id}` : m.href,
    storage: { kind: "setting", key: subpagesKey(m.id) },
    fallback: { items: itemsFromChildren(m.id, m.children ?? []) },
    fields: [
      {
        name: "items", label: isCategoryGroup(m.id) ? `${m.label} 예배 구분(위에서 아래 순서로 메뉴에 보임)` : `${m.label} 부서(위에서 아래 순서로 메뉴에 보임)`, type: "rows", max: 12, min: 1, summary: "label", addLabel: isCategoryGroup(m.id) ? "예배 구분 추가" : "부서 추가",
        of: [
          { name: "label", label: isCategoryGroup(m.id) ? "예배 구분 이름(메뉴·탭에 보임)" : "부서 이름(메뉴·탭에 보임)", type: "text", max: 20, required: true },
          { name: "slug", label: "주소", type: "text", max: 30, hidden: true, auto: "slug", pattern: { re: "^[a-z0-9-]{1,30}$", message: "주소가 올바르지 않습니다." } },
        ],
      },
    ],
  }));

/** 하위 페이지 위쪽 색 띠의 영문 이름과 배경 사진: 대메뉴마다 하나. 그 묶음의 모든 화면에서 고친다 */
const bannerDefs: ContentDef[] = visibleMenus().map((m) => ({
  key: `setting:banner:${m.id}`,
  label: `색 띠 (${m.label})`,
  pagePath: m.href,
  alsoOn: (m.children ?? []).map((c) => c.href).filter((h) => h !== m.href),
  storage: { kind: "setting", key: `banner:${m.id}` },
  fallback: bannerEnglish(m.id) ? { en: bannerEnglish(m.id) } : undefined,
  fields: [
    { name: "en", label: `영문 이름(${m.label} 아래에 보임, 비우면 기본값)`, type: "text", max: 60 },
    { name: "image", label: `배경 사진(${m.label}의 모든 화면에 보임, 비우면 대표 색)`, type: "image", maxSide: 2400 },
  ],
}));

/** 인사말 입력 칸. 홈(`home-greeting`)과 교회소개(`greeting`)가 같은 칸 구성을 쓰되 **저장 위치는 서로 다른 별개 항목**이다(한쪽을 고쳐도 다른 쪽은 바뀌지 않는다) */
const greetingFields: FieldDef[] = [
      { name: "title", label: "제목", type: "text", max: 60 },
      { name: "verse", label: "성구(제목 옆에 작게 보임, 예: 시편 23:3)", type: "text", max: 40 },
      // 본문은 글, 사진, 또는 둘 다. 글 없이 사진만 올려도 된다
      { name: "body", label: "인사말 본문", type: "richtext", max: 3000 },
      { name: "bodyImage", label: "본문 사진(글 아래에 넣거나, 글 대신)", type: "image", maxSide: 2000 },
      { name: "bodyImageAlt", label: "본문 사진 설명(사진 속 글을 못 보는 분께 읽어 드림)", type: "textarea", max: 1000 },
      // 서명도 본문처럼 글, 이미지(손글씨 서명 등), 또는 둘 다. 둘 다 비면 아래 직분+이름이 서명으로 보인다
      { name: "signText", label: "서명 글(본문 아래 오른쪽, 예: 이종문 목사. 비우면 직분+이름)", type: "text", max: 60 },
      { name: "signImage", label: "서명 이미지(글 대신 또는 글 아래에 보임)", type: "image", maxSide: 800 },
      { name: "name", label: "이름", type: "text", max: 40 },
      { name: "role", label: "직분", type: "text", max: 40 },
      { name: "photo", label: "사진", type: "image" },
];

const defs: ContentDef[] = [
  {
    key: "setting:greeting",
    label: "인사말(교회소개)",
    pagePath: "/about",
    storage: { kind: "setting", key: "greeting" },
    fallback: defaultGreeting(church.name), // 저장한 적 없으면 패널에 기본 인사말이 채워져 있다
    fields: greetingFields,
  },
  {
    key: "setting:home-greeting",
    label: "인사말(홈 화면)",
    pagePath: "/",
    storage: { kind: "setting", key: "home-greeting" },
    fallback: defaultGreeting(church.name),
    fields: greetingFields,
  },
  {
    key: "setting:site",
    label: "교회 기본 정보",
    pagePath: "/admin/settings",
    storage: { kind: "setting", key: "site" },
    fallback: siteFallback,
    fields: [
      { name: "logo", label: "로고(머리글·바닥글·탭 아이콘에 보임)", type: "image", maxSide: 600, icons: true },
      { name: "denomination", label: "교단명(머리글의 교회 이름 위에 작게 보임)", type: "text", max: 30 },
      { name: "name", label: "교회 이름", type: "text", max: 40, required: true },
      { name: "tagline", label: "한 줄 소개", type: "text", max: 100 },
      { name: "postcode", label: "우편번호(숫자 5자리, - 없이)", type: "text", max: 5, digits: true, placeholder: "예: 03187", pattern: { re: "^[0-9]{5}$", message: "우편번호는 숫자 5자리로 넣어 주세요." } },
      { name: "address", label: "주소", type: "text", max: 120 },
      { name: "phone", label: "대표 전화(숫자만, - 없이)", type: "text", max: 15, digits: true, placeholder: "예: 0212345678", pattern: { re: "^[0-9]{7,15}$", message: "전화번호는 숫자만 7~15자리로 넣어 주세요." } },
      { name: "fax", label: "팩스(숫자만, - 없이)", type: "text", max: 15, digits: true, placeholder: "예: 0212345679", pattern: { re: "^[0-9]{7,15}$", message: "팩스 번호는 숫자만 7~15자리로 넣어 주세요." } },
      { name: "email", label: "이메일", type: "text", max: 100, pattern: { re: "^[^\\s@<>]+@[^\\s@<>]+\\.[^\\s@<>]+$", message: "이메일 모양을 확인해 주세요." } },
      { name: "youtube", label: "유튜브 주소(https://…)", type: "text", max: 300, pattern: { re: "^https://[^\\s\\\\]+$", message: "https:// 로 시작하는 주소를 넣어 주세요." } },
      { name: "band", label: "밴드 주소(https://…)", type: "text", max: 300, pattern: { re: "^https://[^\\s\\\\]+$", message: "https:// 로 시작하는 주소를 넣어 주세요." } },
      { name: "founded", label: "설립일(예: 1990 또는 1990-05-01)", type: "text", max: 10, pattern: { re: "^[0-9]{4}(-[0-9]{2}-[0-9]{2})?$", message: "1990 또는 1990-05-01 모양으로 넣어 주세요." } },
      { name: "logoAlt", label: "로고 설명(보이지 않는 분께 읽어 드림)", type: "text", max: 60 },
    ],
  },
  {
    key: "setting:menus",
    label: "상단 메뉴 숨기기",
    pagePath: "/admin/settings",
    storage: { kind: "setting", key: "menus" },
    fields: [
      ...church.menus.map((m): FieldDef => ({ name: `hide_${m.id}`, label: `${m.label} 메뉴 숨기기`, type: "toggle" })),
      { name: "gov_presbytery_url", label: "노회 사이트 주소(https://… 상단 ‘노회’가 새 창으로 열립니다. 비우면 https://남경기노회.kr)", type: "text", max: 300, placeholder: "https://남경기노회.kr", pattern: { re: "^https://[^\\s\\\\]+$", message: "https:// 로 시작하는 주소를 넣어 주세요." } },
      { name: "gov_assembly_url", label: "총회 사이트 주소(https://… 비우면 https://gapck.org)", type: "text", max: 300, placeholder: "https://gapck.org", pattern: { re: "^https://[^\\s\\\\]+$", message: "https:// 로 시작하는 주소를 넣어 주세요." } },
    ],
  },
  {
    key: "setting:hero",
    label: "홈 대문 화면",
    pagePath: "/",
    storage: { kind: "setting", key: "hero" },
    fields: [
      { name: "eyebrow", label: "윗글(큰 제목 위에 보임, 비우면 안 보임)", type: "text", max: 40 },
      { name: "title", label: "큰 제목", type: "text", max: 60 },
      { name: "subtitle", label: "작은 제목", type: "text", max: 100 },
      { name: "images", label: "배경 사진(여러 장 한 번에 올리기, 10장까지. 두 장 이상이면 자동 슬라이드. 영상이 있으면 첫 사진은 영상 시작 전 표지)", type: "photos", max: 10, maxSide: 2400 },
      { name: "youtube", label: "배경 영상: 유튜브 주소(선택. 소리 없이 자동 재생·반복됩니다)", type: "text", max: 200, placeholder: "youtube url을 저장해 주세요.", pattern: { re: "^\\s*(https?://)?((www|m)\\.)?(youtube\\.com/(watch\\?|shorts/|embed/|live/)|youtu\\.be/)\\S+$", message: "유튜브 주소(youtube.com 또는 youtu.be)를 넣어 주세요." } },
      { name: "video", label: "배경 영상: MP4 파일(선택. 25MB까지, 올리면 유튜브보다 먼저 보입니다)", type: "video" },
      { name: "textColor", label: "글자색(윗글·큰 제목·작은 제목)", type: "color", fallback: "#ffffff" },
    ],
  },
  {
    key: "setting:quicklinks",
    label: "바로가기 카드",
    pagePath: "/",
    storage: { kind: "setting", key: "quicklinks" },
    fallback: { items: visibleQuickLinks().map((q) => ({ label: q.label, href: q.href })) },
    fields: [
      {
        name: "items", label: "카드", type: "rows", max: 6, summary: "label", addLabel: "카드 추가",
        of: [
          { name: "label", label: "카드 제목", type: "text", max: 12, required: true },
          // 사이트 안 경로(/news) 또는 https 주소만. `//host`, `/\\host`, javascript: 는 거절
          { name: "href", label: "연결할 주소(예: /news 또는 https://…)", type: "text", max: 200, required: true, pattern: { re: "^(/(?![/\\\\])[^\\s\\\\]*|https://[^\\s\\\\]+)$", message: "/ 로 시작하는 사이트 안 주소나 https:// 로 시작하는 주소를 넣어 주세요." } },
        ],
      },
    ],
  },
  {
    key: "setting:home-poster",
    label: "교회소개·표어 포스터(홈)",
    pagePath: "/",
    storage: { kind: "setting", key: "home-poster" },
    fields: [
      { name: "introTitle", label: "(왼쪽)교회소개 큰 타이틀(예: 사랑으로 하나되는 교회)", type: "text", max: 40, accent: true },
      { name: "introSub", label: "교회소개 작은 타이틀(예: 교회 이름)", type: "text", max: 30 },
      { name: "introIcon", label: "교회소개 카드 위 원형 아이콘(비우면 글에 맞게 자동)", type: "select", options: POSTER_ICONS.map((i) => ({ value: i.value, label: i.label })) },
      {
        name: "introItems", label: "교회소개 본문(문단마다 한 칸, 3개까지. 문단 사이에 가는 줄이 들어갑니다)", type: "rows", max: 3, summary: "text", addLabel: "문단 추가",
        of: [{ name: "text", label: "문단(100자까지, 줄을 바꾸면 그대로 줄이 바뀝니다)", type: "textarea", max: 100, required: true }],
      },
      { name: "introImage", label: "교회소개 사진(선택: 교회 전경·로고. 있으면 글자가 조금 작아집니다)", type: "image", maxSide: 1200 },
      { name: "introImageAlt", label: "교회소개 사진 설명(사진을 못 보는 분께 읽어 드림. 사진을 넣으면 꼭 적어 주세요)", type: "text", max: 100 },
      { name: "introFont", label: "교회소개 글꼴(비우면 제목만 명조)", type: "select", options: [{ value: "sans", label: "고딕" }, { value: "serif", label: "명조" }] },
      { name: "mottoImage", label: "(오른쪽)교회 표어 포스터 사진(칸에 비율 그대로 전부 보임)", type: "image", maxSide: 2000, accent: true, hint: "권장 크기: 가로 1296 × 세로 840px(가로형, 비율 약 1.54 : 1). 이 비율로 만들면 칸에 빈틈없이 꽉 찹니다. 다른 비율은 잘리지 않고 전부 보이지만 위아래나 좌우에 흰 여백이 생깁니다. 네 모서리 20px 안쪽에는 글을 넣지 마세요(둥근 모서리). 올릴 때 자동으로 WebP로 줄여 저장됩니다." },
      { name: "mottoImageAlt", label: "표어 포스터 설명(포스터에 적힌 글을 그대로 적어 주세요. 못 보는 분께 읽어 드림)", type: "textarea", max: 500 },
    ],
  },
  {
    key: "setting:vision",
    label: "우리의 비전",
    pagePath: "/",
    storage: { kind: "setting", key: "vision" },
    fields: [
      { name: "title", label: "제목", type: "text", max: 40 },
      { name: "image", label: "배경 사진(없으면 홈 대문 사진)", type: "image", maxSide: 2400 },
      {
        name: "items", label: "비전 칸", type: "rows", max: 8, summary: "title", addLabel: "칸 추가",
        of: [
          { name: "title", label: "이름", type: "text", max: 30, required: true },
          { name: "body", label: "설명", type: "textarea", max: 200 },
        ],
      },
    ],
  },
  {
    key: "setting:worship",
    label: "예배 안내문",
    pagePath: "/worship",
    storage: { kind: "setting", key: "worship" },
    fields: [
      { name: "lead", label: "소개 글", type: "richtext", max: 600 },
      { name: "noticeTitle", label: "알림 제목", type: "text", max: 30 },
      { name: "noticeBody", label: "알림 내용", type: "textarea", max: 600 },
    ],
  },
  {
    key: "list:worship",
    label: "예배 시간",
    pagePath: "/worship",
    storage: { kind: "list", listKey: "worship" },
    maxRows: 30,
    fields: SLOT,
  },
  {
    key: "list:ministries",
    label: "부서별 모임",
    pagePath: "/worship",
    storage: { kind: "list", listKey: "ministries" },
    maxRows: 40,
    fields: SLOT,
  },
  {
    key: "setting:intro",
    label: "교회소개(교회 안내)",
    pagePath: "/about/intro",
    storage: { kind: "setting", key: "intro" },
    // 저장한 적 없으면 패널에 기본 문구가 채워져 있다(화면과 같은 값: src/lib/intro.ts)
    fallback: { items: INTRO_DEFAULT_ITEMS, verse: INTRO_DEFAULT_VERSE, verseRef: INTRO_DEFAULT_VERSE_REF },
    fields: [
      {
        name: "items", label: "안내 카드(위에서 아래 순서로 1번부터 번호가 붙음)", type: "rows", max: 12, summary: "title", addLabel: "카드 추가",
        of: [
          { name: "title", label: "제목(비우면 그 카드는 보이지 않음)", type: "text", max: 40, required: true },
          { name: "body", label: "내용(줄바꿈하면 문단이 나뉨)", type: "textarea", max: 2000 },
        ],
      },
      { name: "verse", label: "아래 띠 성구 본문(비우면 띠가 보이지 않음)", type: "textarea", max: 300 },
      { name: "verseRef", label: "성구 출처(예: 요한복음 3:16)", type: "text", max: 40 },
    ],
  },
  {
    key: "setting:offering",
    label: "온라인 헌금",
    pagePath: "/worship/offering",
    storage: { kind: "setting", key: "offering" },
    // 저장한 적 없으면 패널에 기본 문구가 채워져 있다(화면과 같은 값: src/lib/offering.ts)
    fallback: { ...OFFERING_DEFAULTS },
    fields: [
      { name: "heading", label: "큰 카드 제목", type: "text", max: 40 },
      { name: "intro", label: "큰 카드 안내 글", type: "richtext", max: 600 },
      {
        name: "accounts", label: "계좌(첫 번째 계좌가 큰 카드에, 나머지는 아래 목록에 보임)", type: "rows", max: 10, summary: "bank", addLabel: "계좌 추가",
        of: [
          { name: "purpose", label: "용도(예: 십일조)", type: "text", max: 40 },
          { name: "bank", label: "입금은행", type: "text", max: 30, required: true },
          { name: "number", label: "계좌번호(복사 단추가 이 번호를 복사함)", type: "text", max: 40, required: true },
          { name: "holder", label: "예금주(교회 이름)", type: "text", max: 30, required: true },
        ],
      },
      { name: "depositTitle", label: "입금내역 카드 제목", type: "text", max: 30 },
      { name: "depositText", label: "입금내역 전달 방법(줄바꿈 가능)", type: "textarea", max: 300 },
      { name: "contactTitle", label: "문의 카드 제목", type: "text", max: 30 },
      { name: "contactText", label: "문의 안내 글(줄바꿈 가능)", type: "textarea", max: 300 },
      { name: "contactRole", label: "문의 담당(예: 사무간사)", type: "text", max: 20 },
      { name: "contactPhone", label: "문의 전화번호(비우면 전화번호 줄만 보이지 않음)", type: "text", max: 40 },
      { name: "pillar1", label: "아래 띠 첫째 문구", type: "text", max: 30 },
      { name: "pillar2", label: "아래 띠 둘째 문구", type: "text", max: 30 },
      { name: "pillar3", label: "아래 띠 셋째 문구", type: "text", max: 30 },
      { name: "pillar4", label: "아래 띠 넷째 문구", type: "text", max: 30 },
      { name: "verse", label: "아래 띠 성구", type: "textarea", max: 300 },
    ],
  },
  {
    key: "setting:location",
    label: "오시는 길(지도·교통 안내)",
    pagePath: "/about/location",
    storage: { kind: "setting", key: "location" },
    // 주소·전화·팩스는 "교회 기본 정보"에서 한 번만 고친다. 지도는 그 주소로 자동 표시된다
    fields: [
      { name: "mapEmbed", label: "지도 주소(선택. 구글 지도 \"퍼가기\" 주소를 넣으면 교회 이름·별점이 보이는 지도가 됨. 비우면 교회 주소로 자동 표시)", type: "text", max: 600, pattern: { re: "^https://www\\.google\\.com/maps/embed\\?\\S*$", message: "구글 지도의 '지도 퍼가기'에서 복사한 https://www.google.com/maps/embed? 로 시작하는 주소를 넣어 주세요." } },
      { name: "directionsTitle", label: "교통 안내 구역 제목(비우면 '교통편 안내')", type: "text", max: 30 },
      {
        name: "directions", label: "교통 안내", type: "rows", max: 8, summary: "title", addLabel: "안내 추가",
        of: [
          { name: "title", label: "제목(예: 버스, 자가용, 지하철, 도보, 주차 — 제목에 맞는 아이콘이 앞에 붙음)", type: "text", max: 30, required: true },
          { name: "body", label: "내용", type: "richtext", max: 600 },
        ],
      },
    ],
  },
  {
    key: "setting:shuttle",
    label: "차량운행",
    pagePath: "/about/location",
    storage: { kind: "setting", key: "shuttle" },
    fields: [
      {
        name: "cars", label: "차량(1호차, 2호차…). 등록하면 '차량운행' 탭이 생김", type: "rows", max: 12, summary: "name", addLabel: "차량 추가",
        of: [
          { name: "name", label: "차량 이름(예: 1호차)", type: "text", max: 20, required: true },
          { name: "table", label: "운행표 — 첫 열은 장소, 나머지 열은 예배 종류(열 추가·지우기). 순서 번호는 자동", type: "table", maxCols: 8, maxRows: 60, maxCell: 100, sample: "shuttle" },
        ],
      },
    ],
  },
  {
    key: "list:history",
    label: "교회 연혁",
    pagePath: "/about/history",
    storage: { kind: "list", listKey: "history" },
    maxRows: 150,
    paste: "history",
    fields: [
      { name: "year", label: "연도(숫자 4자리)", type: "text", max: 4, required: true, pattern: { re: "^[0-9]{4}$", message: "연도를 숫자 4자리로 입력해 주세요. (예: 1995)" } },
      {
        name: "entries", label: "그해의 일", type: "rows", max: 20, summary: "date", addLabel: "일 추가",
        of: [
          { name: "date", label: "날짜(예: 3. 1)", type: "text", max: 20 },
          { name: "lines", label: "내용(한 줄에 하나씩)", type: "lines", max: 10, maxEach: 200, required: true },
        ],
      },
    ],
  },
  {
    key: "list:staff",
    label: "섬기는 분들",
    pagePath: "/about/staff",
    storage: { kind: "list", listKey: "staff" },
    maxRows: 100,
    summary: "name",
    fields: [
      { name: "group", label: "구분(예: 담임목사, 부목사, 장로. 원로목사·당회장·담임목사는 맨 위에 따로 보임)", type: "text", max: 40 },
      { name: "name", label: "이름", type: "text", max: 40, required: true },
      { name: "role", label: "직분", type: "text", max: 40 },
      { name: "email", label: "E-mail", type: "text", max: 100, pattern: { re: "^[^\\s@<>]+@[^\\s@<>]+\\.[^\\s@<>]+$", message: "이메일 모양을 확인해 주세요." } },
      { name: "photo", label: "사진", type: "image" },
    ],
  },
];

defs.push(...subpageDefs, ...bannerDefs); // 화면 내용 항목 뒤에 보이게 맨 끝에 둔다

for (const d of defs) if (d.key !== contentKeyOf(d.storage)) throw new Error(`레지스트리 키 불일치: ${d.key}`);

const byKey = new Map(defs.map((d) => [d.key, d]));

/** 설정으로 만드는 안내 페이지(`/<대>/<소>`, 메뉴에 없으면 `/p/<이름>`): 이름마다 같은 모양의 항목을 만든다 */
const INFO_SLUG = /^[a-z0-9-]+(?:\/[a-z0-9-]+){0,2}$/;
/** 선교 안내 페이지의 편집 패널에서 뺄 칸(공동체 등 다른 안내 페이지는 그대로) */
const MISSION_HIDDEN = new Set(["verseRef"]);
function infoPageDef(slug: string): ContentDef {
  const def = infoPageDefAll(slug);
  return slug.split("/")[0] === "mission" ? { ...def, fields: def.fields.filter((f) => !MISSION_HIDDEN.has(f.name)) } : def;
}
function infoPageDefAll(slug: string): ContentDef {
  return {
    key: `setting:page:${slug}`,
    label: "안내 페이지",
    pagePath: infoHref(slug),
    storage: { kind: "setting", key: `page:${slug}` },
    fields: [
      // 화면에 보이는 순서(위에서 아래): 제목 → 대표 사진 → 부제·성구 → 소개 글 → 섬기는 이들 → Photo Gallery
      { name: "title", label: "제목", type: "text", max: 40, required: true },
      { name: "image", label: "대표 사진(제목 아래 큰 사진)", type: "image", maxSide: 2000 },
      { name: "imageAlt", label: "대표 사진 설명(보이지 않는 분께 읽어 드림)", type: "text", max: 150 },
      { name: "youtube", label: "대표 영상: 유튜브 주소(선택. 넣으면 대표 사진 자리에 영상이 나옵니다)", type: "text", max: 200, placeholder: "youtube url을 저장해 주세요.", pattern: { re: "^\\s*(https?://)?((www|m)\\.)?(youtube\\.com/(watch\\?|shorts/|embed/|live/)|youtu\\.be/)\\S+$", message: "유튜브 주소(youtube.com 또는 youtu.be)를 넣어 주세요." } },
      { name: "video", label: "대표 영상: MP4 파일(선택. 25MB까지, 올리면 유튜브·사진보다 먼저 보입니다)", type: "video" },
      { name: "autoplay", label: "대표 영상 자동 재생·반복(소리 없이 시작, 방문자가 소리를 켤 수 있음)", type: "toggle", defaultOn: true },
      { name: "tagline", label: "부제(가운데 큰 글, 예: 말씀으로 자라나는 꿈나무)", type: "text", max: 60 },
      { name: "verse", label: "성구 본문(부제 아래, 따옴표는 자동)", type: "text", max: 200 },
      { name: "verseRef", label: "성구 출처(예: 에베소서 4장 15절)", type: "text", max: 40 },
      { name: "lead", label: "소개 글", type: "richtext", max: 1000 },
      { name: "factsTitle", label: "카드 제목(예: 섬기는 이들. 비우면 제목 없음)", type: "text", max: 20 },
      { name: "facts", label: "카드 내용(항목: 내용, 두 줄씩 나란히 보임)", type: "rows", max: 12, summary: "label", addLabel: "항목 추가", of: [
        { name: "label", label: "항목(예: 지도)", type: "text", max: 20, required: true },
        { name: "value", label: "내용(예: 홍길동 전도사)", type: "text", max: 100 },
      ] },
      { name: "sections", label: "구역(제목 + 표 또는 목록. 여러 개면 나란히 보임. 예: 협력선교사 표, 협력교회 목록)", type: "rows", max: 6, summary: "heading", addLabel: "구역 추가", of: [
        { name: "heading", label: "구역 제목(예: 협력선교사)", type: "text", max: 30 },
        { name: "items", label: "목록(한 줄에 하나씩, 표가 없을 때 보임)", type: "lines", max: 40, maxEach: 60 },
        { name: "table", label: "표(만들면 목록 대신 보임)", type: "table", maxCols: 6, maxRows: 40, maxCell: 60, sample: "table" },
      ] },
      { name: "gallery", label: "Photo Gallery(옆으로 넘겨 보는 활동 사진, 20장까지 한 번에 여러 장 올리기)", type: "photos", max: 20, maxSide: 1600 },
    ],
  };
}

export const getDef = (key: string): ContentDef | undefined => {
  const hit = byKey.get(key);
  if (hit) return hit;
  const m = /^setting:page:(.+)$/.exec(key);
  return m && INFO_SLUG.test(m[1]) ? infoPageDef(m[1]) : undefined;
};
const HOME_ORDER = ["setting:hero", "setting:quicklinks", "setting:home-poster", "setting:home-greeting", "setting:vision"];
export const defsOfPage = (pagePath: string): ContentDef[] => {
  // 말씀나눔 같은 "예배 구분" 묶음: 게시판 주소(/sermon) 에서 구분 추가 → 색 띠 순서
  const cat = CATEGORY_GROUP_IDS.find((g) => pagePath === `/${g}`);
  if (cat) return [...subpageDefs.filter((d) => d.key === `setting:${subpagesKey(cat)}`), ...bannerDefs.filter((d) => d.key === `setting:banner:${cat}`)];
  const slug = /^\/p\/(.+)$/.exec(pagePath)?.[1] ?? infoSlug(pagePath);
  if (slug && INFO_SLUG.test(slug)) {
    const path = infoHref(slug);
    // 순서: 부서 추가(그 묶음이면) → 안내 페이지 → 색 띠
    const group = slug.split("/")[0];
    return [...subpageDefs.filter((d) => d.key === `setting:${subpagesKey(group)}`), infoPageDef(slug), ...bannerDefs.filter((d) => d.pagePath === path || d.alsoOn?.includes(path) || (EDITABLE_GROUP_IDS.includes(group) && d.key === `setting:banner:${group}`))];
  }
  const list = defs.filter((d) => d.pagePath === pagePath || d.alsoOn?.includes(pagePath));
  // 홈 패널은 화면에 보이는 순서대로
  return pagePath === "/" ? list.sort((a, b) => HOME_ORDER.indexOf(a.key) - HOME_ORDER.indexOf(b.key)) : list;
};
export const allDefs = () => defs;
