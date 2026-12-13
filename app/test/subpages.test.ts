import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { infoHref, infoSlug } from "../src/church";
import { defsOfPage, getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";
import { itemsFromChildren, resolveChildren } from "../src/lib/subpages";

const base = [{ label: "어린이부", href: "/fellowship/kids" }, { label: "청년부", href: "/p/fellowship/young" }];

test("저장한 적 없으면 설정 파일의 하위 메뉴가 부서 목록이 된다", () => {
  assert.deepEqual(itemsFromChildren("fellowship", base), [{ label: "어린이부", slug: "kids" }, { label: "청년부", slug: "young" }]);
  assert.deepEqual(resolveChildren("fellowship", base, undefined), base);
});

test("저장한 부서 목록이 메뉴가 된다(순서·이름·주소), 잘못된 줄은 뺀다", () => {
  const c = resolveChildren("fellowship", base, { items: [{ label: "유아부", slug: "baby" }, { label: "", slug: "x" }, { label: "나쁜주소", slug: "A B" }, { label: "청년부", slug: "young" }] });
  assert.deepEqual(c, [{ label: "유아부", href: "/fellowship/baby" }, { label: "청년부", href: "/fellowship/young" }]);
  assert.deepEqual(resolveChildren("fellowship", base, { items: [] }), base, "모두 비면 기본으로");
});

test("공동체 묶음의 새 주소는 모두 안내 페이지", () => {
  assert.equal(infoSlug("/fellowship/dabc123"), "fellowship/dabc123");
  assert.equal(infoHref("fellowship/dabc123"), "/fellowship/dabc123");
  assert.equal(infoSlug("/fellowship/a/b"), undefined);
});

test("편집 패널: 부서 추가 → 안내 페이지 → 색 띠 순서", () => {
  assert.deepEqual(defsOfPage("/fellowship/kids").map((d) => d.key), ["setting:subpages:fellowship", "setting:page:fellowship/kids", "setting:banner:fellowship"]);
  assert.deepEqual(defsOfPage("/fellowship/anything").map((d) => d.key), ["setting:subpages:fellowship", "setting:page:fellowship/anything", "setting:banner:fellowship"]);
  assert.ok(!defsOfPage("/mission/abroad").some((d) => d.key.startsWith("setting:subpages")));
});

test("부서 저장: 새 줄에 영문 주소를 자동으로 붙이고, 기존 주소는 그대로, 1개 이상 필요", () => {
  const def = getDef("setting:subpages:fellowship")!;
  const r = validateContent(def, { items: [{ label: "어린이부", slug: "kids" }, { label: "새 부서" }] });
  assert.ok(r.ok);
  const items = (r.ok ? r.value : {}) as { items: { label: string; slug: string }[] };
  assert.equal(items.items[0].slug, "kids");
  assert.match(items.items[1].slug, /^d[a-z0-9]{1,6}$/);
  assert.ok(!validateContent(def, { items: [] }).ok, "부서가 하나도 없으면 저장 못 함");
  assert.ok(!validateContent(def, { items: [{ label: "A", slug: "same" }, { label: "B", slug: "same" }] }).ok, "주소가 겹치면 저장 못 함");
  assert.ok(!validateContent(def, { items: [{ label: "", slug: "kids" }] }).ok, "이름을 비우면 저장 못 함");
});

test("부서를 지워도 그 주소는 같은 묶음(공동체)이라 색 띠·탭이 그대로다, 다른 묶음은 영향 없음", async () => {
  const { groupIn } = await import("../src/db/site");
  const menus = [
    { id: "fellowship", label: "공동체", href: "/fellowship/young", children: [{ label: "청년부", href: "/fellowship/young" }] },
    { id: "about", label: "교회소개", href: "/about", children: [{ label: "인사말", href: "/about" }] },
  ];
  assert.equal(groupIn(menus, "/fellowship/kids")?.id, "fellowship", "지운 부서 주소");
  assert.equal(groupIn(menus, "/fellowship/young")?.id, "fellowship");
  assert.equal(groupIn(menus, "/about/zzz"), null, "다른 묶음은 이 규칙이 없다");
});

test("지운 부서 주소는 방문자에게 없는 페이지, 색 띠 설정은 부서 목록과 따로 저장된다", () => {
  assert.notEqual(getDef("setting:subpages:fellowship")!.storage.kind === "setting" && (getDef("setting:subpages:fellowship")!.storage as { key: string }).key, (getDef("setting:banner:fellowship")!.storage as { key: string }).key);
  const src = readFileSync(new URL("../components/site/info-page.tsx", import.meta.url), "utf8");
  assert.match(src, /removed && !editing/);
});
