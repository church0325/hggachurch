import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOARD_IDS } from "../src/church";
import { BOARD_TITLES, MAX_IMAGES, postFields } from "../src/content/posts";
import { PAGE_SIZE } from "../src/db/posts";
import { GALLERY_BOARDS, isGalleryBoard } from "../src/lib/board-view";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("갤러리 유형 게시판: 갤러리와 선교이야기(story)", () => {
  assert.deepEqual([...GALLERY_BOARDS], ["gallery", "story"]);
  assert.ok(isGalleryBoard("gallery") && isGalleryBoard("story"));
  for (const b of ["news", "bulletin", "mission", "notice", "gal"]) assert.ok(!isGalleryBoard(b), b);
});

test("선교이야기는 갤러리와 같은 설정: 사진 60장·12개씩·사진 설명 필수, 제목은 '선교이야기'", () => {
  assert.ok(BOARD_IDS.includes("story"));
  assert.equal(BOARD_TITLES.story, "선교이야기");
  assert.equal(MAX_IMAGES.story, MAX_IMAGES.gallery);
  assert.equal(PAGE_SIZE.story, PAGE_SIZE.gallery);
  const alt = (b: string) => JSON.stringify(postFields(b).find((f) => f.name === "images"));
  assert.equal(alt("story"), alt("gallery"));
});

test("설정 검사 스크립트의 게시판 목록은 앱과 같다", () => {
  const m = /const BOARD_IDS = (\[[^\]]*\])/.exec(read("scripts/use-church.mjs"))!;
  assert.deepEqual(JSON.parse(m[1]), BOARD_IDS);
});

test("목록·상세·관리 화면은 '갤러리 유형'을 한 함수로 판단한다(갤러리 글자 직접 비교 없음)", () => {
  for (const f of ["app/[board]/page.tsx", "app/[board]/[id]/page.tsx"]) {
    const src = read(f);
    assert.match(src, /isGalleryBoard\(board\)/, f);
    assert.ok(!/board === "gallery"/.test(src), `${f}: 직접 비교`);
  }
  assert.match(read("app/admin/page.tsx"), /story:/);
});

test("예시 설정: 선교 메뉴에 '선교이야기'(/story)가 있고 게시판에 story가 있다(게시판 5개 이하)", () => {
  const cfg = JSON.parse(read("../seeds/_example/church.config.json"));
  const mission = cfg.menus.find((m: { id: string }) => m.id === "mission");
  assert.ok(mission.children.some((c: { label: string; href: string }) => c.label === "선교이야기" && c.href === "/story"));
  assert.ok(cfg.boards.includes("story") && cfg.boards.length <= 5);
});

test("갤러리 유형 목록의 카드는 자기 게시판의 글로 간다(선교이야기 카드가 /gallery/로 가서 404가 나던 오류)", () => {
  const grid = read("components/site/gallery-grid.tsx");
  assert.ok(!/\/gallery\/\$\{/.test(grid), "갤러리 주소 고정 금지");
  assert.match(grid, /href=\{`\/\$\{board\}\/\$\{r\.id\}`\}/);
  assert.match(read("app/[board]/page.tsx"), /<GalleryGrid board=\{board\}/);
});
