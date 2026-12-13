import type { ContentDef, ContentValue, FieldDef } from "./types";
import { stableStringify } from "./hash";

export type Change = { label: string; before: string; after: string };

const show = (f: FieldDef, v: unknown): string => {
  if (v === undefined || v === null || v === "") return "(비어 있음)";
  if (f.type === "toggle") return v ? "켜짐" : "꺼짐";
  if (f.type === "select") return f.options.find((o) => o.value === v)?.label ?? String(v);
  return String(v);
};

/** 저장 전 확인창에 보여 줄 "바뀐 항목" 요약. 같으면 빈 배열 */
export function describeChanges(def: ContentDef, before: ContentValue | undefined, after: ContentValue): Change[] {
  if (def.storage.kind === "setting") {
    const b = (before ?? {}) as Record<string, unknown>;
    const a = after as Record<string, unknown>;
    return def.fields
      .filter((f) => stableStringify(b[f.name]) !== stableStringify(a[f.name]))
      .map((f) => ({ label: `${def.label} · ${f.label}`, before: show(f, b[f.name]), after: show(f, a[f.name]) }));
  }
  const b = (before ?? []) as unknown[];
  const a = after as unknown[];
  if (stableStringify(b) === stableStringify(a)) return [];
  return [{ label: def.label, before: `${b.length}줄`, after: `${a.length}줄` }];
}
