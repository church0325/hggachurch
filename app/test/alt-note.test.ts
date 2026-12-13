import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ALT_REQUIRED_NOTE, isAltField } from "../src/lib/alt-text";
import { validatePost } from "../src/content/posts";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("사진 설명 필수 안내 문구는 한 곳에서 정하고, 사진 설명 칸만 알아본다", () => {
  assert.equal(ALT_REQUIRED_NOTE, "시각장애인을 돕기 위한 필수 조건입니다.");
  for (const n of ["alt", "imageAlt", "bodyImageAlt", "logoAlt"]) assert.ok(isAltField(n), n);
  for (const n of ["title", "altitude", "salt", "image", "name"]) assert.ok(!isAltField(n), n);
});

test("사진 설명을 비우면 오류 문구에도 같은 안내가 들어간다(글 쓰기·편집 패널 공통)", () => {
  const r = validatePost("gallery", { title: "t", date: "2026-12-06", images: [{ path: "/media/posts/a.webp", alt: "" }] });
  assert.ok(!r.ok && r.errors?.["images.0.alt"]?.includes(ALT_REQUIRED_NOTE), JSON.stringify(r));
  const def = { ...getDef("setting:page:fellowship/kids")!, fields: [{ name: "imageAlt", label: "대표 사진 설명", type: "text" as const, max: 150, required: true }] };
  const v = validateContent(def, {});
  assert.ok(!v.ok && Object.values(v.errors).some((m) => m.includes(ALT_REQUIRED_NOTE)));
});

test("화면 문구: '사진 설명' 옆에는 '꼭 필요' 대신 안내 문구를 쓴다(글 쓰기·패널 공통 부품)", () => {
  const form = read("components/admin/post-form.tsx");
  assert.match(form, /ALT_REQUIRED_NOTE/);
  assert.ok(!/사진 \{i \+ 1\} 설명\{altRequired && <span className="eu-req"> \(꼭 필요\)/.test(form));
  const fields = read("components/admin/fields.tsx");
  assert.ok(!fields.includes('<span className="eu-req"> (꼭 필요)</span>'), "필수 표시는 공통 부품으로");
  assert.match(fields, /function ReqMark/);
  assert.match(fields, /isAltField\(/);
});
