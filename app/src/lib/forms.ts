/**
 * 노회 서식 게시판(`/forms`). 서식 한 건 = 글(posts, board=forms) 하나 + 파일 최대 3개(hwp·pdf·hwpx, post_files).
 * 글 테이블에 새 칸을 만들지 않고(말씀나눔과 같은 방식) 본문(body)에 카테고리·서식번호·설명을 JSON 한 줄로 둔다.
 * 읽고 쓰는 규칙·파일명 분석·파일 내용 확인은 이 파일에 모은다(서버·관리자 화면·개발자 스크립트가 같이 쓴다).
 */
export const FORMS_BOARD = "forms";
export const FORM_EXTS = ["hwp", "pdf", "hwpx"] as const;
export type FormExt = (typeof FORM_EXTS)[number];
export const isFormExt = (s: string): s is FormExt => (FORM_EXTS as readonly string[]).includes(s);

/** 카테고리(탭) 8개. 표시 이름(label)은 탭에 보이고, full은 자료 목차의 원문 이름 */
export const FORM_CATEGORIES = [
  { slug: "church", label: "교회", code: "가", full: "가. 교회" },
  { slug: "pastor", label: "목사", code: "나", full: "나. 목사" },
  { slug: "district", label: "시찰회→노회", code: "다", full: "다. 시찰회에서 노회로" },
  { slug: "committee", label: "부서→노회", code: "라", full: "라. 상비부 각부 및 각 특별위원회에서 노회로" },
  { slug: "agency", label: "산하기관", code: "마", full: "마. 노회 산하기관 보고" },
  { slug: "motion", label: "헌의부", code: "바", full: "바. 헌의" },
  { slug: "trial", label: "재판", code: "사", full: "사. 재판" },
  { slug: "issued", label: "발급서류", code: "아", full: "아. 노회 발급" },
  // 9번째 탭: 서식 전체가 한 문서로 된 원본 파일(관리자가 개정판으로 바꿀 수 있다). 번호 머리글자는 '원'
  { slug: "original", label: "서식원본파일", code: "원", full: "원본. 서식 원본 파일" },
] as const;
export type FormCategory = (typeof FORM_CATEGORIES)[number];
export const categoryBySlug = (slug: string | undefined): FormCategory | undefined => FORM_CATEGORIES.find((c) => c.slug === slug);
/** 자료 파일명의 `[가. 교회]` 같은 목차 이름(또는 탭 이름·머리글자)으로 카테고리 찾기 */
export const categoryByName = (name: string): FormCategory | undefined => {
  const n = name.normalize("NFC").trim();
  return FORM_CATEGORIES.find((c) => c.full === n || c.label === n || c.slug === n);
};

export const CODE_RE = /^[가-힣]-\d{2}$/;
export const FORM_TITLE_MAX = 80;
export const FORM_NOTE_MAX = 200;

export type FormMeta = { category: string; code: string; note?: string };

/** 글 본문 칸에 넣을 JSON(키 순서가 늘 같아서 category 로 걸러 찾을 수 있다) */
export const encodeForm = (m: FormMeta): string => JSON.stringify({ category: m.category, code: m.code, ...(m.note?.trim() ? { note: m.note.trim() } : {}) });

/** 본문 칸 → 서식 값. 모양이 맞지 않으면 null */
export function decodeForm(body: string | null | undefined): FormMeta | null {
  if (!body) return null;
  try {
    const v = JSON.parse(body) as Record<string, unknown>;
    const s = (k: string) => (typeof v[k] === "string" ? (v[k] as string) : "");
    const note = s("note");
    return { category: s("category"), code: s("code"), ...(note ? { note } : {}) };
  } catch { return null; }
}

/** 카테고리로 글을 찾는 SQL LIKE 무늬(슬러그는 영문 소문자라 안전하다) */
export const categoryLike = (slug: string): string => `%"category":"${slug}"%`;

export type FormInput = { title: string; category: string; code: string; note?: string };
/** 저장 전 확인. 문제가 있으면 칸별 안내를 돌려준다 */
export function validateForm(raw: FormInput): { ok: true; value: FormInput } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const title = raw.title.normalize("NFC").trim(), code = raw.code.normalize("NFC").trim(), note = (raw.note ?? "").trim();
  if (!title) errors.title = "제목을 적어 주세요.";
  else if (title.length > FORM_TITLE_MAX) errors.title = `제목은 ${FORM_TITLE_MAX}자까지 적을 수 있습니다.`;
  const cat = categoryBySlug(raw.category);
  if (!cat) errors.category = "카테고리를 골라 주세요.";
  if (!CODE_RE.test(code)) errors.code = "서식번호를 가-01 처럼 적어 주세요.";
  else if (cat && code[0] !== cat.code) errors.code = `이 카테고리의 서식번호는 ‘${cat.code}-’로 시작합니다.`;
  if (note.length > FORM_NOTE_MAX) errors.note = `설명은 ${FORM_NOTE_MAX}자까지 적을 수 있습니다.`;
  if (/["\\<>]/.test(note)) errors.note = "설명에 쓸 수 없는 글자(따옴표·<·>·\\)가 있습니다.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { title, category: raw.category, code, ...(note ? { note } : {}) } };
}

/** 정렬 키: 서식번호(머리글자 순서 → 번호) */
export const codeOrder = (code: string): number => {
  const i = FORM_CATEGORIES.findIndex((c) => c.code === code[0]);
  return (i < 0 ? 99 : i) * 1000 + (Number(code.slice(2)) || 0);
};

/** 자료 파일명 `[가. 교회] 가-01_교회 설립 인가 청원서.hwp` 분석. 규칙에 안 맞으면 null */
const FILE_RE = /^\[(?<category>[^\]]+)\]\s(?<code>[가-힣])-(?<number>\d{2})_(?<name>.+)\.(?<ext>hwp|pdf|hwpx)$/;
export type ParsedFormFile = { category: string; code: string; title: string; ext: FormExt; note?: string };
/** 서식 전체가 한 문서인 원본 파일(`강원노회_서식.hwp` 등)은 이름 규칙 대신 이 이름으로 알아본다 */
const ORIGINAL_RE = /^강원노회[ _]서식\.(?<ext>hwp|pdf|hwpx)$/;
export const ORIGINAL_TITLE = "강원노회 서식 전체(원본 문서)";
export const ORIGINAL_NOTE = "제136회 정기노회(2021.04.05) 판, 서식 92종이 한 문서로 묶인 원본(106쪽)";
export function parseFormFile(fileName: string): ParsedFormFile | null {
  const o = ORIGINAL_RE.exec(fileName.normalize("NFC"));
  if (o?.groups) return { category: "original", code: "원-01", title: ORIGINAL_TITLE, ext: o.groups.ext as FormExt, note: ORIGINAL_NOTE };
  const m = FILE_RE.exec(fileName.normalize("NFC"));
  const g = m?.groups;
  if (!g) return null;
  const cat = categoryByName(g.category);
  if (!cat || cat.code !== g.code) return null;
  return { category: cat.slug, code: `${g.code}-${g.number}`, title: g.name.trim(), ext: g.ext as FormExt };
}

/** 같은 서식(카테고리+번호)의 파일끼리 묶기. 규칙에 안 맞는 이름은 rejected 로 */
export function groupFormFiles<T extends { name: string }>(files: T[]) {
  const groups = new Map<string, { category: string; code: string; title: string; note?: string; files: Partial<Record<FormExt, T>> }>();
  const rejected: T[] = [];
  for (const f of files) {
    const p = parseFormFile(f.name);
    if (!p) { rejected.push(f); continue; }
    const key = `${p.category}/${p.code}`;
    const g = groups.get(key) ?? { category: p.category, code: p.code, title: p.title, ...(p.note ? { note: p.note } : {}), files: {} };
    g.files[p.ext] = f;
    groups.set(key, g);
  }
  return { groups: [...groups.values()].sort((a, b) => codeOrder(a.code) - codeOrder(b.code)), rejected };
}

/** 파일 내용(앞부분 바이트)으로 형식 확인 — 확장자만 믿지 않는다 */
export function sniffDoc(b: Uint8Array): FormExt | null {
  const at = (o: number, s: string) => s.split("").every((c, i) => b[o + i] === c.charCodeAt(0));
  if (b.length > 5 && at(0, "%PDF-")) return "pdf";
  if (b.length > 8 && [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((v, i) => b[i] === v)) return "hwp";
  if (b.length > 38 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4 && at(30, "mimetype")) return "hwpx";
  return null;
}

export const MAX_DOC = 10 * 1024 * 1024;
export const DOC_TYPES: Record<FormExt, string> = { hwp: "application/x-hwp", hwpx: "application/vnd.hancom.hwpx", pdf: "application/pdf" };
export const docKey = (sha256: string, ext: FormExt) => `files/${sha256.slice(0, 32)}.${ext}`;

/** 내려받을 때의 Content-Disposition: ASCII 대체 이름 + UTF-8 이름(한글 파일명이 깨지지 않게) */
export function contentDisposition(name: string, inline = false): string {
  const clean = name.replace(/[\r\n"\\]/g, "_");
  const ascii = clean.replace(/[^\x20-\x7e]/g, "_");
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(clean).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}

/** 목록·내려받기에 쓰는 파일 이름: 번호_제목.확장자 */
export const downloadName = (code: string, title: string, ext: FormExt) => `${code}_${title}.${ext}`.replace(/[\\/:*?"<>|]/g, "_");

/** 노회 서식 페이지의 고정 묶음(색 띠 이름 + 카테고리 탭). 상단 메뉴(menus)와 별개라 PageShell 이 이것을 그대로 쓴다 */
export const FORMS_GROUP = { id: "presbytery", label: "노회", href: "/forms", children: FORM_CATEGORIES.map((c) => ({ label: c.label, href: `/forms?s=${c.slug}` })) };
