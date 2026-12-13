/**
 * 편집 가능한 항목 선언 (docs/08 §3.2).
 * 페이지가 "수정할 항목"을 선언하면 서버 검증·초안 저장·패널 폼이 모두 이 선언 하나를 본다.
 */
export type SelectOption = { value: string; label: string };

export type FieldDef =
  /** hidden = 편집 화면에 보이지 않고 저장된 값만 보존(예: 부서 주소). auto "slug" = 비어 있으면 저장할 때 서버가 겹치지 않는 영문 주소를 만든다 */
  | { name: string; label: string; type: "text"; max: number; required?: boolean; pattern?: { re: string; message: string }; hidden?: boolean; auto?: "slug"; placeholder?: string; /** 정수(숫자)만: 입력 중 숫자가 아닌 글자는 지우고 숫자 자판을 띄운다. 저장 때도 숫자만 받는다 */ digits?: boolean; /** 수정 패널에서 항목 이름을 붉은색으로 강조 */ accent?: boolean }
  | { name: string; label: string; type: "textarea"; max: number; required?: boolean }
  /** defaultOn = 값이 없을 때(처음) 켜진 것으로 본다 */
  | { name: string; label: string; type: "toggle"; defaultOn?: boolean }
  | { name: string; label: string; type: "select"; options: SelectOption[]; required?: boolean }
  /** 한 줄에 하나씩 적는 글 목록(저장은 글 배열). max = 줄 수, maxEach = 줄당 글자 수 */
  | { name: string; label: string; type: "lines"; max: number; maxEach: number; required?: boolean }
  /** 간단한 표(머리글 + 줄). 저장은 { head: string[], rows: string[][] } */
  | { name: string; label: string; type: "table"; maxCols: number; maxRows: number; maxCell: number; sample?: "shuttle" | "table" }
  /** 굵게·링크·문단만 쓰는 서식 글. 저장 형식은 `**굵게**`, `[글자](주소)`, 빈 줄=문단 (HTML을 저장하지 않는다) */
  | { name: string; label: string; type: "richtext"; max: number; required?: boolean }
  /** 사진 한 장(`/media/site/...` 경로). 브라우저가 줄여서 올린다. maxSide = 긴 변 최대 픽셀(기본 1600) */
  | { name: string; label: string; type: "image"; maxSide?: number; icons?: boolean; /** 사진 고르기 위에 보이는 크기 안내 */ hint?: string; /** 수정 패널에서 항목 이름을 붉은색으로 강조 */ accent?: boolean }
  /** 영상 파일 하나(`/media/site/….mp4`). 줄이지 않고 그대로 올라가며 25MB까지 */
  | { name: string; label: string; type: "video" }
  /** 사진 여러 장(한 번에 여러 장 올리기). 저장은 [{ image: "/media/…", alt?: "설명" }]. max = 최대 장수 */
  | { name: string; label: string; type: "photos"; max: number; maxSide?: number }
  /** 글자색 등 색 하나(`#rrggbb`). 비우면 기본색. fallback = 비었을 때 색상표에 보일 색 */
  | { name: string; label: string; type: "color"; fallback: string }
  /** 줄 목록(설정 안에서 쓰는 반복 항목, 예: 비전 4칸). 사진+글 한 묶음도 이 방식. summary = 줄 제목으로 쓸 항목 이름 */
  | { name: string; label: string; type: "rows"; of: FieldDef[]; max: number; min?: number; summary?: string; addLabel?: string };

export type Storage = { kind: "setting"; key: string } | { kind: "list"; listKey: string };

export type ContentDef = {
  /** "setting:greeting" 처럼 저장 위치에서 만든 키. 서버는 이 키만 받는다 */
  key: string;
  /** 사람용 이름 (바뀐 항목 요약·이전 버전 목록에 표시) */
  label: string;
  /** 이 항목이 보이는 화면 ("가서 보기", 페이지 단위 저장·버리기의 묶음 기준) */
  pagePath: string;
  storage: Storage;
  /** setting: 객체의 항목들 / list: 한 행의 항목들 */
  fields: FieldDef[];
  /** 이 항목이 함께 보이는 다른 화면(그 화면의 편집 패널에도 나온다. 초안은 하나를 공유) */
  alsoOn?: string[];
  /** setting 전용: 한 번도 저장된 적 없을 때 편집 패널에 채워 보여 줄 값(church.config.json 기본값) */
  fallback?: Record<string, unknown>;
  /** list 전용: 줄 카드의 제목으로 쓸 항목 이름(없으면 첫 글 항목) */
  summary?: string;
  /** list 전용: 행 수 상한 (기본 200) */
  maxRows?: number;
  /** list 전용: 엑셀 붙여넣기 방식(편집 패널에 붙여넣기 상자와 샘플 파일 탭이 생김) */
  paste?: "history";
};

export type ContentValue = Record<string, unknown> | Record<string, unknown>[];
export type FieldErrors = Record<string, string>;

export const contentKeyOf = (s: Storage) => (s.kind === "setting" ? `setting:${s.key}` : `list:${s.listKey}`);
