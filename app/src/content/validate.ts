import { altRequiredError, isAltField } from "../lib/alt-text";
import type { ContentDef, ContentValue, FieldDef, FieldErrors } from "./types";

export type Validated = { ok: true; value: ContentValue } | { ok: false; errors: FieldErrors };

const MEDIA_PATH = /^\/media\/(posts|site)\/[A-Za-z0-9._/-]{1,200}$/;
export const LINK_OK = /^(https?:\/\/|mailto:|tel:|\/(?!\/))[^\s]*$/i;
const LINK_IN_TEXT = /\[([^\]]*)\]\(([^)]*)\)/g;
const cpLen = (s: string) => Array.from(s).length;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** 한글 조합형 통일(NFC), 줄바꿈 통일, 제어 문자 제거 */
export function cleanText(s: string, multiline: boolean): string {
  let t = s.normalize("NFC").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
  if (!multiline) t = t.replace(/[\n\t]+/g, " ");
  return t.trim();
}

/** 칸이 비었는지(빈 줄 판정용): 빈 글, 없음, 빈 목록, 꺼진 스위치 */
function empty(raw: unknown): boolean {
  if (raw === undefined || raw === null || raw === false) return true;
  if (typeof raw === "string") return cleanText(raw, true) === "";
  if (Array.isArray(raw)) return raw.every((r) => (isObject(r) ? Object.values(r).every(empty) : empty(r)));
  return false;
}
/** 필수 칸을 비웠을 때 문구(사진 설명 칸은 시각장애인 안내를 덧붙인다) */
const requiredMsg = (f: { name: string; label: string }) => (isAltField(f.name) ? altRequiredError() : `${f.label}을(를) 입력해 주세요.`);
const blankRow = (fields: FieldDef[], r: unknown) => isObject(r) && fields.every((f) => empty(r[f.name]));

/** 한 칸 검증. 오류는 errors[key]에 쓰고, 값이 없으면 undefined(저장하지 않음) */
function check(f: FieldDef, raw: unknown, key: string, errors: FieldErrors): unknown {
  const fail = (m: string) => { errors[key] = m; return undefined; };
  switch (f.type) {
    case "text":
    case "textarea":
    case "richtext": {
      if (raw === undefined || raw === null || raw === "") return f.required ? fail(requiredMsg(f)) : undefined;
      if (typeof raw !== "string") return fail("글자만 입력할 수 있습니다.");
      const t = cleanText(raw, f.type !== "text");
      if (t === "") return f.required ? fail(requiredMsg(f)) : undefined;
      if (cpLen(t) > f.max) return fail(`${f.max}자까지 쓸 수 있습니다. (지금 ${cpLen(t)}자)`);
      if (f.type === "text" && f.digits && !/^[0-9]+$/.test(t)) return fail("숫자만 입력해 주세요. (- 없이)");
      if (f.type === "text" && f.pattern && !new RegExp(f.pattern.re).test(t)) return fail(f.pattern.message);
      if (f.type === "richtext") {
        for (const m of t.matchAll(LINK_IN_TEXT)) {
          if (!LINK_OK.test(m[2])) return fail("링크 주소는 http://, https://, mailto:, tel: 또는 /로 시작해야 합니다.");
        }
      }
      return t;
    }
    case "lines": {
      if (raw === undefined || raw === null) return f.required ? fail(`${f.label}을(를) 입력해 주세요.`) : undefined;
      if (!Array.isArray(raw) || raw.some((x) => typeof x !== "string")) return fail("글줄 모양이 올바르지 않습니다.");
      const lines = (raw as string[]).map((x) => cleanText(x, false)).filter(Boolean);
      if (lines.length === 0) return f.required ? fail(`${f.label}을(를) 입력해 주세요.`) : undefined;
      if (lines.length > f.max) return fail(`${f.max}줄까지 쓸 수 있습니다. (지금 ${lines.length}줄)`);
      const long = lines.findIndex((x) => cpLen(x) > f.maxEach);
      return long >= 0 ? fail(`한 줄은 ${f.maxEach}자까지 쓸 수 있습니다. (${long + 1}번째 줄 ${cpLen(lines[long])}자)`) : lines;
    }
    case "table": {
      if (raw === undefined || raw === null) return undefined;
      if (!isObject(raw) || !Array.isArray(raw.head) || !Array.isArray(raw.rows)) return fail("표 모양이 올바르지 않습니다.");
      const cell = (x: unknown) => (typeof x === "string" ? cleanText(x, false) : null);
      const head = raw.head.map(cell);
      if (head.length === 0) return undefined;
      if (head.length > f.maxCols) return fail(`열은 ${f.maxCols}개까지 만들 수 있습니다.`);
      if (head.some((h) => h === null || h === "")) return fail("표 맨 윗줄(제목)의 빈 칸을 채워 주세요.");
      if (raw.rows.length > f.maxRows) return fail(`표는 ${f.maxRows}줄까지 만들 수 있습니다.`);
      const rows: string[][] = [];
      for (const r of raw.rows) {
        if (!Array.isArray(r) || r.length > head.length) return fail("표의 줄 모양이 올바르지 않습니다.");
        const cells = head.map((_, i) => cell(r[i] ?? "") ?? "");
        if (cells.every((c) => c === "")) continue; // 빈 줄은 버린다
        if (cells.some((c) => cpLen(c) > f.maxCell)) return fail(`표의 한 칸은 ${f.maxCell}자까지 쓸 수 있습니다.`);
        rows.push(cells);
      }
      return { head: head as string[], rows };
    }
    case "toggle":
      if (raw === undefined || raw === null) return undefined;
      return typeof raw === "boolean" ? raw : fail("켜기/끄기 값이 올바르지 않습니다.");
    case "select": {
      if (raw === undefined || raw === null || raw === "") return f.required ? fail(`${f.label}을(를) 선택해 주세요.`) : undefined;
      return typeof raw === "string" && f.options.some((o) => o.value === raw) ? raw : fail("선택할 수 없는 값입니다.");
    }
    case "color": {
      if (raw === undefined || raw === null || raw === "") return undefined;
      return typeof raw === "string" && /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toLowerCase() : fail("색 값이 올바르지 않습니다.");
    }
    case "image": {
      if (raw === undefined || raw === null || raw === "") return undefined;
      return typeof raw === "string" && MEDIA_PATH.test(raw) && !raw.includes("..") ? raw : fail("사진 주소가 올바르지 않습니다.");
    }
    case "video": {
      if (raw === undefined || raw === null || raw === "") return undefined;
      return typeof raw === "string" && /^\/media\/site\/[A-Za-z0-9]{1,100}\.mp4$/.test(raw) ? raw : fail("영상 주소가 올바르지 않습니다.");
    }
    case "photos": {
      if (raw === undefined || raw === null) return undefined;
      if (!Array.isArray(raw)) return fail("사진 목록 모양이 올바르지 않습니다.");
      const list = raw.filter((p) => isObject(p) && !empty(p.image));
      if (list.length > f.max) return fail(`사진은 ${f.max}장까지 올릴 수 있습니다.`);
      const out: { image: string; alt?: string }[] = [];
      list.forEach((p, i) => {
        const item = p as Record<string, unknown>;
        if (typeof item.image !== "string" || !MEDIA_PATH.test(item.image) || item.image.includes("..")) { errors[`${key}.${i}.image`] = "사진 주소가 올바르지 않습니다."; return; }
        const alt = typeof item.alt === "string" ? cleanText(item.alt, false) : "";
        if (cpLen(alt) > 100) { errors[`${key}.${i}.alt`] = `100자까지 쓸 수 있습니다. (지금 ${cpLen(alt)}자)`; return; }
        out.push(alt ? { image: item.image, alt } : { image: item.image });
      });
      return out;
    }
    case "rows": {
      if (raw === undefined || raw === null) return undefined;
      if (!Array.isArray(raw)) return fail("목록 모양이 올바르지 않습니다.");
      if (raw.length > f.max) return fail(`${f.max}줄까지 만들 수 있습니다.`);
      const rows: Record<string, unknown>[] = [];
      raw.forEach((r, i) => {
        if (blankRow(f.of, r)) return; // 추가만 하고 비워 둔 줄은 버린다
        const v = object(f.of, r, `${key}.${i}.`, errors);
        if (v) rows.push(v);
      });
      if (f.min !== undefined && rows.length < f.min) errors[key] = `${f.min}줄 이상 있어야 합니다.`;
      // 자동 주소(slug): 비어 있는 줄에 겹치지 않는 영문 주소를 붙이고, 겹치면 거절
      for (const sub of f.of) {
        if (sub.type !== "text" || sub.auto !== "slug") continue;
        const used = new Set(rows.map((x) => x[sub.name]).filter((x): x is string => typeof x === "string"));
        const seen = new Set<string>();
        rows.forEach((x, i) => {
          const cur = x[sub.name];
          if (typeof cur === "string") {
            if (seen.has(cur)) errors[`${key}.${i}.${sub.name}`] = "같은 주소가 겹칩니다.";
            seen.add(cur);
            return;
          }
          let s = "";
          do { s = `d${Math.random().toString(36).slice(2, 8)}`; } while (used.has(s));
          used.add(s);
          x[sub.name] = s;
        });
      }
      return rows;
    }
  }
}

function object(fields: FieldDef[], raw: unknown, prefix: string, errors: FieldErrors): Record<string, unknown> | undefined {
  if (!isObject(raw)) {
    errors[prefix ? prefix.replace(/\.$/, "") : "_"] = "값의 모양이 올바르지 않습니다.";
    return undefined;
  }
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = check(f, raw[f.name], `${prefix}${f.name}`, errors);
    if (v !== undefined) out[f.name] = v;
  }
  return out;
}

/**
 * 선언(def)에 맞게 값을 검증·정리한다. 선언에 없는 항목은 버린다(임의 항목 쓰기 차단).
 * 오류 키: setting "title" / 줄 목록 "items.0.title" / list "0.name"(행 번호는 0부터, 화면에 보이는 줄 기준).
 */
export function validateContent(def: ContentDef, raw: unknown): Validated {
  const errors: FieldErrors = {};
  if (def.storage.kind === "setting") {
    const v = object(def.fields, raw, "", errors);
    return Object.keys(errors).length || !v ? { ok: false, errors } : { ok: true, value: v };
  }
  if (!Array.isArray(raw)) return { ok: false, errors: { _: "목록 모양이 올바르지 않습니다." } };
  const max = def.maxRows ?? 200;
  if (raw.length > max) return { ok: false, errors: { _: `${max}줄까지 만들 수 있습니다.` } };
  const rows: Record<string, unknown>[] = [];
  raw.forEach((r, i) => {
    if (blankRow(def.fields, r)) return;
    const v = object(def.fields, r, `${i}.`, errors);
    if (v) rows.push(v);
  });
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value: rows };
}
