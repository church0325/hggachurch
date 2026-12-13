import assert from "node:assert/strict";
import { test } from "node:test";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";

test("안내 페이지 편집 항목은 화면 순서대로: 제목 → 대표 사진 → 부제·성구 → 소개 → 카드 → 구역 → 사진 모음(Photo Gallery)", () => {
  const names = getDef("setting:page:fellowship/kids")!.fields.map((f) => f.name);
  assert.deepEqual(names, ["title", "image", "imageAlt", "youtube", "video", "autoplay", "tagline", "verse", "verseRef", "lead", "factsTitle", "facts", "sections", "gallery"]);
});

test("사진 모음은 여러 장 한 번에 올리는 칸(20장), 대표 사진은 사진 칸", () => {
  const f = getDef("setting:page:mission/abroad")!.fields;
  const gallery = f.find((x) => x.name === "gallery")!;
  assert.equal(gallery.type, "photos");
  assert.equal(gallery.type === "photos" ? gallery.max : 0, 20);
  assert.equal(f.find((x) => x.name === "image")!.type, "image");
});

test("사진 모음 검증: 주소·설명 정리, 빈 줄 버림, 20장 초과·이상한 주소 거절", () => {
  const def = getDef("setting:page:fellowship/kids")!;
  const p = (n: number) => ({ image: `/media/site/p${n}.webp` });
  const ok = validateContent(def, { title: "t", gallery: [p(1), { ...p(2), alt: " 활동 모습 " }, { image: "" }] });
  assert.ok(ok.ok);
  assert.deepEqual((ok.ok && (ok.value as any).gallery), [p(1), { ...p(2), alt: "활동 모습" }]);
  assert.ok(validateContent(def, { title: "t", gallery: Array.from({ length: 20 }, (_, i) => p(i)) }).ok);
  assert.ok(!validateContent(def, { title: "t", gallery: Array.from({ length: 21 }, (_, i) => p(i)) }).ok, "21장");
  assert.ok(!validateContent(def, { title: "t", gallery: [{ image: "https://x.example/a.jpg" }] }).ok, "바깥 주소");
  assert.ok(!validateContent(def, { title: "t", gallery: "x" }).ok);
});

test("화면 영역 규칙: 한 영역이 여러 칸을 보여 주면 data-edit-field에 이름을 공백으로 모두 적는다", async () => {
  const { readFileSync } = await import("node:fs");
  const has = (file: string, re: RegExp) => assert.match(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"), re, `${file}: ${re}`);
  has("components/site/info-page.tsx", /data-edit-field="image imageAlt youtube video autoplay"/);
  has("components/site/info-page.tsx", /data-edit-field="verse verseRef"/);
  has("components/site/info-page.tsx", /data-edit-field="facts factsTitle"/);
  has("app/worship/offering/page.tsx", /data-edit-field="contactPhone contactRole"/);
  has("app/worship/offering/page.tsx", /data-edit-field=\{`pillar\$\{i \+ 1\}`\}/);
  has("app/worship/page.tsx", /data-edit-field="noticeBody noticeTitle"/);
  has("app/about/page.tsx", /data-edit-field="signText name role"/);
  has("app/page.tsx", /data-edit-field="bodyImage bodyImageAlt"/);
  has("components/site/page-template.tsx", /setting:\$\{subpagesKey\(group\.id\)\}/);
});

test("테두리는 시간이 지나도 사라지지 않고, 이름 하나를 공백 구분 목록에서 찾는다", async () => {
  const { readFileSync } = await import("node:fs");
  const ui = readFileSync(new URL("../components/admin/edit-ui.tsx", import.meta.url), "utf8");
  assert.ok(!/setTimeout\([^)]*eu-hl/.test(ui) && !ui.includes('classList.remove("eu-hl"), 2200'), "시간으로 지우지 않는다");
  assert.match(ui, /data-edit-field~=/);
});

test("대표 사진·갤러리 사진 호버 효과: 호버 되는 기기에서만, 동작 줄이기에서는 끔", async () => {
  const { readFileSync } = await import("node:fs");
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(css, /@media \(hover: hover\) \{[^@]*\.ip-hero:hover img, \.ps-item:hover img \{ transform: scale\(1\.06\)/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{[^@]*\.ip-hero:hover img/);
});

test("대표 영상: 유튜브 주소 해석, MP4 확인, 칸 순서·검증", async () => {
  const { youtubeId } = await import("../src/lib/youtube");
  const ID = "dQw4w9WgXcQ";
  for (const u of [`https://www.youtube.com/watch?v=${ID}&t=5`, `youtu.be/${ID}?si=x`, `https://m.youtube.com/shorts/${ID}`, `https://www.youtube.com/embed/${ID}`, `https://www.youtube.com/live/${ID}`]) assert.equal(youtubeId(u), ID, u);
  for (const u of ["", "https://example.com/watch?v=" + ID, "https://www.youtube.com/watch?v=short", "javascript:alert(1)", "https://youtube.com.evil.com/watch?v=" + ID]) assert.equal(youtubeId(u), null, u);
  const { sniffMp4 } = await import("../src/content/image");
  assert.ok(sniffMp4(new Uint8Array([0, 0, 0, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0])));
  assert.ok(!sniffMp4(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])));
  const def = getDef("setting:page:fellowship/kids")!;
  const names = def.fields.map((x) => x.name);
  assert.deepEqual(names.slice(1, 6), ["image", "imageAlt", "youtube", "video", "autoplay"]);
  assert.ok(validateContent(def, { title: "t", youtube: `https://youtu.be/${ID}`, video: "/media/site/abc123.mp4" }).ok);
  assert.ok(!validateContent(def, { title: "t", youtube: "https://example.com/x" }).ok, "유튜브 아님");
  assert.ok(!validateContent(def, { title: "t", video: "/media/site/a.webp" }).ok, "mp4 아님");
  assert.ok(!validateContent(def, { title: "t", video: "https://x.example/a.mp4" }).ok, "바깥 주소");
});

test("유튜브 칸에는 기본 안내 문구(placeholder)가 있다", () => {
  const f = getDef("setting:page:fellowship/kids")!.fields.find((x) => x.name === "youtube")!;
  assert.equal(f.type === "text" ? f.placeholder : "", "youtube url을 저장해 주세요.");
});

test("수정 패널 항목 이름 앞 아이콘: 이름·종류로 고르고, 모든 항목 이름은 아이콘과 함께 그린다", async () => {
  const { iconFor } = await import("../components/admin/field-icon");
  assert.equal(iconFor({ name: "youtube", type: "text" }), "youtube");
  assert.equal(iconFor({ name: "video", type: "video" }), "video");
  assert.equal(iconFor({ name: "image", type: "image" }), "image");
  assert.equal(iconFor({ name: "gallery", type: "photos" }), "images");
  assert.equal(iconFor({ name: "lead", type: "richtext" }), "paragraph");
  assert.equal(iconFor({ name: "facts", type: "rows" }), "layers");
  assert.equal(iconFor({ name: "verse", type: "text" }), "quote");
  assert.equal(iconFor({ name: "title", type: "text" }), "text");
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../components/admin/fields.tsx", import.meta.url), "utf8");
  assert.ok(!/\{f\.label\}/.test(src.replace(/alt=\{`\$\{f\.label\} 미리보기`\}/, "")), "아이콘 없이 이름만 그리는 곳이 없다");
});

test("대표 영상 자동 재생·반복: 기본 켬, 동작 줄이기 존중 / 수정 패널은 처음에 모두 닫힘", async () => {
  const { readFileSync } = await import("node:fs");
  const f = getDef("setting:page:fellowship/kids")!.fields.find((x) => x.name === "autoplay")!;
  assert.ok(f.type === "toggle" && f.defaultOn === true);
  assert.ok(validateContent(getDef("setting:page:fellowship/kids")!, { title: "t", autoplay: false }).ok);
  const media = readFileSync(new URL("../components/site/hero-media.tsx", import.meta.url), "utf8");
  assert.match(media, /prefers-reduced-motion/);
  assert.match(media, /autoplay=1&mute=1&loop=1&playlist=/);
  assert.match(media, /muted=\{auto\} loop=\{auto\}/);
  assert.match(readFileSync(new URL("../components/site/info-page.tsx", import.meta.url), "utf8"), /page\.autoplay !== false/);
  const ui = readFileSync(new URL("../components/admin/edit-ui.tsx", import.meta.url), "utf8");
  assert.ok(!ui.includes("d.items[0]?.key"), "첫 항목을 자동으로 열지 않는다");
});
