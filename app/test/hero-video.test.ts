import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";
import { heroMedia, youtubeBackground } from "../src/lib/hero-media";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("히어로 편집 칸: 배경 사진(여러 장) 다음에 유튜브 주소·MP4 영상 칸이 있고 글자색이 마지막", () => {
  const names = getDef("setting:hero")!.fields.map((f) => f.name);
  assert.deepEqual(names, ["eyebrow", "title", "subtitle", "images", "youtube", "video", "textColor"]);
  assert.equal(getDef("setting:hero")!.fields.find((f) => f.name === "video")!.type, "video");
});

test("히어로 영상 검증: 유튜브 주소·MP4 경로만 받는다", () => {
  const def = getDef("setting:hero")!;
  assert.ok(validateContent(def, { youtube: "https://youtu.be/dQw4w9WgXcQ", video: "/media/site/abc123.mp4" }).ok);
  assert.ok(validateContent(def, { youtube: "" , video: "" }).ok, "비우면 영상 없음");
  assert.ok(!validateContent(def, { youtube: "https://evil.example/x" }).ok);
  assert.ok(!validateContent(def, { video: "/media/site/x.exe" }).ok);
  assert.ok(!validateContent(def, { video: "https://evil.example/a.mp4" }).ok);
});

test("영상 고르기: MP4 > 유튜브 > 사진 > 없음 (알아볼 수 없는 유튜브 주소는 건너뜀)", () => {
  assert.deepEqual(heroMedia({ video: "/media/site/a.mp4", youtube: "https://youtu.be/dQw4w9WgXcQ", image: "/media/site/p.webp" }), { kind: "video", src: "/media/site/a.mp4", poster: "/media/site/p.webp" });
  assert.deepEqual(heroMedia({ youtube: "https://youtu.be/dQw4w9WgXcQ", image: "/media/site/p.webp" }), { kind: "youtube", id: "dQw4w9WgXcQ" });
  assert.deepEqual(heroMedia({ youtube: "https://not-youtube.example/x", image: "/media/site/p.webp" }), { kind: "image", src: "/media/site/p.webp" });
  assert.deepEqual(heroMedia({ image: "/media/site/p.webp" }), { kind: "image", src: "/media/site/p.webp" });
  assert.deepEqual(heroMedia({}), { kind: "none" });
  assert.deepEqual(heroMedia(undefined), { kind: "none" });
});

test("유튜브 배경 주소: 소리 없이 자동 재생·반복, 조작부 숨김", () => {
  const u = youtubeBackground("dQw4w9WgXcQ");
  assert.ok(u.startsWith("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?"));
  for (const q of ["autoplay=1", "mute=1", "loop=1", "playlist=dQw4w9WgXcQ", "controls=0", "playsinline=1", "rel=0"]) assert.ok(u.includes(q), q);
});

test("히어로 화면: 배경 영상 층(글 뒤), 어둡게 덮기, 멈춤 단추, 움직임 줄이기면 영상 없음", () => {
  const hero = read("components/site/hero.tsx");
  assert.match(hero, /HeroBackdrop/);
  assert.match(hero, /heroMedia\(/);
  const bd = read("components/site/hero-backdrop.tsx");
  assert.match(bd, /data-edit-field="images youtube video"/);
  assert.match(bd, /^"use client"/);
  for (const c of ["prefers-reduced-motion", "autoPlay", "muted", "loop", "playsInline", "IntersectionObserver", "hero-play", "aria-pressed"]) assert.match(bd, new RegExp(c), c);
  const css = read("app/globals.css");
  assert.match(css, /\.hero-media \{[^}]*position: absolute/);
  assert.match(css, /\.hero-media video, \.hero-media iframe/);
  assert.match(css, /\.hero\.has-video::before/);
});

test("히어로 배경 사진은 여러 장 한 번에 올리는 칸(10장), 두 장 이상이면 자동 슬라이드", () => {
  const f = getDef("setting:hero")!.fields.find((x) => x.name === "images")!;
  assert.equal(f.type, "photos");
  assert.equal(f.type === "photos" ? f.max : 0, 10);
  assert.equal(f.type === "photos" ? f.maxSide : 0, 2400);
  const p = (n: number) => ({ image: `/media/site/p${n}.webp` });
  assert.ok(validateContent(getDef("setting:hero")!, { images: [p(1), p(2), p(3)] }).ok);
  assert.ok(!validateContent(getDef("setting:hero")!, { images: Array.from({ length: 11 }, (_, i) => p(i)) }).ok, "11장");
});

test("사진 고르기: 여러 장이면 슬라이드, 한 장이면 그대로, 예전 단일 사진(image)도 읽는다", () => {
  const img = (n: number) => ({ image: `/media/site/p${n}.webp` });
  assert.deepEqual(heroMedia({ images: [img(1), img(2), img(3)] }), { kind: "slides", srcs: ["/media/site/p1.webp", "/media/site/p2.webp", "/media/site/p3.webp"] });
  assert.deepEqual(heroMedia({ images: [img(1)] }), { kind: "image", src: "/media/site/p1.webp" });
  assert.deepEqual(heroMedia({ image: "/media/site/old.webp" }), { kind: "image", src: "/media/site/old.webp" });
  assert.deepEqual(heroMedia({ image: "/media/site/old.webp", images: [img(1), img(2)] }), { kind: "slides", srcs: ["/media/site/p1.webp", "/media/site/p2.webp"] });
  assert.deepEqual(heroMedia({ video: "/media/site/a.mp4", images: [img(1), img(2)] }), { kind: "video", src: "/media/site/a.mp4", poster: "/media/site/p1.webp" });
  assert.deepEqual(heroMedia({ images: [] }), { kind: "none" });
});

test("예전 히어로 값(image)은 편집 패널에서 사진 목록(images)으로 이어진다", async () => {
  const { upgradeHero } = await import("../src/content/legacy");
  assert.deepEqual(upgradeHero({ title: "t", image: "/media/site/old.webp" }), { title: "t", images: [{ image: "/media/site/old.webp" }] });
  assert.deepEqual(upgradeHero({ title: "t", images: [{ image: "/media/site/a.webp" }], image: "/media/site/old.webp" }), { title: "t", images: [{ image: "/media/site/a.webp" }] });
  assert.deepEqual(upgradeHero({ title: "t" }), { title: "t" });
});

test("히어로 슬라이드 화면: 겹쳐 쌓은 사진이 자동으로 바뀌고(즉시 시작), 멈춤 단추·움직임 줄이기 대응", () => {
  const bd = read("components/site/hero-backdrop.tsx");
  for (const c of ["slides", "hero-slide", "setInterval", "SLIDE_MS", "document.hidden"]) assert.match(bd, new RegExp(c), c);
  assert.match(read("components/site/hero.tsx"), /kind === "slides"/);
  assert.match(read("app/globals.css"), /\.hero-slide \{[^}]*opacity: 0/);
  assert.match(read("app/globals.css"), /\.hero-slide\.on \{[^}]*opacity: 1/);
  assert.match(read("app/page.tsx"), /heroMedia|firstHeroImage/);
});

test("멈춤 단추는 평소 숨김: 마우스를 올리거나 키보드 선택·터치 때 나타나고, 멈춘 동안은 계속 보인다", () => {
  const css = read("app/globals.css");
  const base = /\.hero-play \{([^}]*)\}/.exec(css)![1];
  assert.match(base, /opacity:\s*0/);
  assert.match(base, /pointer-events:\s*none/);
  assert.match(css, /\.hero:hover \.hero-play/);
  assert.match(css, /\.hero-play:focus-visible/);
  assert.match(css, /\.hero-play\.on/);
  assert.match(css, /\.hero-play\[aria-pressed="true"\]/);
  const bd = read("components/site/hero-backdrop.tsx");
  for (const c of ["pointerdown", "closest\\(\"\\.hero\"\\)", "setTimeout", "REVEAL_MS"]) assert.match(bd, new RegExp(c), c);
  assert.match(bd, /hero-play\$\{shown \? " on" : ""\}/);
});
