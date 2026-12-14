/**
 * Firestore 컬렉션 이름과 문서 모양(docs/05 §4). 시각은 UTC ISO 문자열, 주일 날짜는 YYYY-MM-DD 문자열.
 * 관계형 표를 쓰지 않으므로 조인 대신 글 문서 안에 사진 목록을 함께 담는다(비정규화).
 */
export const POST_STATUS = ["draft", "published", "hidden"] as const;
export type PostStatus = (typeof POST_STATUS)[number];

export const C = {
  users: "users",
  sessions: "sessions",
  auditLog: "auditLog",
  pushSubscriptions: "pushSubscriptions",
  pushLog: "pushLog",
  /** settings/{key} = { value, updatedBy, updatedAt } */
  settings: "settings",
  /** lists/{listKey} = { items: [...], updatedBy, updatedAt } */
  lists: "lists",
  /** drafts/{contentKey} = { value, version, baseHash, pagePath, updatedBy, updatedAt } */
  drafts: "drafts",
  /** revisions/{id} = { entity, entityId, snapshot, authorId, createdAt } */
  revisions: "revisions",
  posts: "posts",
  /** media/{storageKey의 /→~} = { storageKey, thumbKey, mime, width, height, bytes, sha256, alt, refs, createdAt } */
  media: "media",
  /** boardMeta/{board} = { years: {연도: 개수}, services: {예배구분: {연도: 개수}} } — 연도 탭용 집계 */
  boardMeta: "boardMeta",
} as const;

export type PostImage = { key: string; thumbKey: string | null; alt: string | null; width: number | null; height: number | null };
export type PostDoc = {
  id: string; board: string; date: string; title: string; summary: string | null; body: string | null;
  status: PostStatus; authorId: string | null; publishedAt: string | null; deletedAt: string | null; version: number;
  createdAt: string; updatedAt: string;
  images: PostImage[]; photoCount: number; cover: { key: string; thumbKey: string | null } | null;
  /** 말씀나눔 예배 구분(본문 JSON 안의 값을 따로 저장) */
  service: string | null;
};
export type PushLogDoc = { id: string; title: string; body: string; url: string | null; total: number; sent: number; failed: number; removed: number; cursor: string | null; done: boolean; createdBy: string | null; createdAt: string };
