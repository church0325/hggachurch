import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";

const def = () => getDef("setting:page:mission/abroad")!;
const seed = () => JSON.parse(readFileSync(new URL("../../seeds/_example/seed.json", import.meta.url), "utf8")).settings ?? JSON.parse(readFileSync(new URL("../../seeds/_example/seed.json", import.meta.url), "utf8"));

test("안내 페이지 소개 글 다음에 '구역(제목 + 표 또는 목록)' 항목이 있고, 사진 모음 앞에 온다", () => {
  const names = def().fields.map((f) => f.name);
  assert.ok(names.indexOf("sections") > names.indexOf("facts") && names.indexOf("sections") < names.indexOf("gallery"));
  const s = def().fields.find((f) => f.name === "sections")!;
  assert.equal(s.type, "rows");
  assert.deepEqual(s.type === "rows" ? s.of.map((x) => x.name) : [], ["heading", "items", "table"]);
});

test("구역 검증: 제목·표·목록 정리, 빈 구역 버림, 7개 초과 거절", () => {
  const ok = validateContent(def(), {
    title: "해외선교",
    sections: [
      { heading: " 협력선교사 ", table: { head: ["선교국", "선교사"], rows: [["몽골", "강민석"], ["", ""]] } },
      { heading: "협력교회", items: ["가온교회", " ", "다솜교회"] },
      { heading: "", items: [] },
    ],
  });
  assert.ok(ok.ok);
  const v = (ok.ok ? (ok.value as any).sections : []) as any[];
  assert.equal(v.length, 2);
  assert.equal(v[0].heading, "협력선교사");
  assert.deepEqual(v[0].table, { head: ["선교국", "선교사"], rows: [["몽골", "강민석"]] });
  assert.deepEqual(v[1].items, ["가온교회", "다솜교회"]);
  const many = Array.from({ length: 7 }, (_, i) => ({ heading: `구역${i}`, items: ["a"] }));
  assert.ok(!validateContent(def(), { title: "t", sections: many }).ok);
});

test("화면: 구역은 온라인 헌금과 같은 카드 디자인(배지·♥ 구분선·장식 띠)이고 부품을 헌금 화면과 함께 쓴다", () => {
  const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
  const tsx = read("components/site/info-page.tsx");
  assert.match(tsx, /data-edit-field="sections"/);
  for (const c of ["of-info", "of-cards", "of-card", "of-badge", "of-band"]) assert.match(tsx, new RegExp(c), c);
  assert.match(tsx, /from "\.\/of-parts"/);
  assert.match(read("app/worship/offering/page.tsx"), /from "\.\.\/\.\.\/\.\.\/components\/site\/of-parts"/);
  assert.ok(!/function Sprig/.test(read("app/worship/offering/page.tsx")), "장식 부품은 한 곳에만 둔다");
});

test("예시 시드: 해외선교는 협력선교사 표, 국내선교는 협력교회·협력단체 목록이 기본값", () => {
  const s = seed();
  const abroad = s["page:mission/abroad"], domestic = s["page:mission/domestic"];
  assert.match(abroad.lead, /^샘플교회가 함께하는 해외 선교사님들을 소개합니다\.$/);
  assert.equal(abroad.sections[0].heading, "협력선교사");
  assert.deepEqual(abroad.sections[0].table.head, ["선교국", "선교사"]);
  assert.equal(abroad.sections[0].table.rows.length, 5);
  assert.deepEqual(domestic.sections.map((x: any) => x.heading), ["협력교회", "협력단체"]);
  assert.equal(domestic.sections[0].items.length, 6);
  assert.equal(domestic.sections[1].items.length, 6);
});

test("선교 페이지 편집 패널에는 '성구 출처' 칸이 없고, 공동체 등 다른 안내 페이지는 그대로 있다", () => {
  const names = (slug: string) => getDef(`setting:page:${slug}`)!.fields.map((f) => f.name);
  for (const s of ["mission/abroad", "mission/domestic"]) {
    assert.ok(!names(s).includes("verseRef"), s);
    assert.ok(names(s).includes("verse"), `${s}: 성구 본문은 그대로`);
  }
  for (const s of ["fellowship/kids", "fellowship/young", "about/x"]) assert.ok(names(s).includes("verseRef"), s);
});
