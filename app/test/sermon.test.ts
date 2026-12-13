import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOARD_IDS, infoSlug } from "../src/church";
import { BOARD_TITLES, MAX_IMAGES, validatePost } from "../src/content/posts";
import { defsOfPage } from "../src/content/registry";
import { PAGE_SIZE } from "../src/db/posts";
import { CATEGORY_GROUP_IDS, itemsFromChildren, resolveChildren } from "../src/lib/subpages";
import { decodeSermon, encodeSermon, serviceLike, sermonThumb, validateSermon } from "../src/lib/sermon";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const seed = JSON.parse(readFileSync(new URL("../../seeds/_example/church.config.json", import.meta.url), "utf8")) as { menus: { id: string; label: string; href: string; children?: { label: string; href: string }[] }[]; boards: string[] };

test("메뉴: 교회소개·말씀나눔·예배안내·공동체·선교사역·커뮤니티 순서, 선교는 '선교사역'", () => {
  assert.deepEqual(seed.menus.map((m) => m.label), ["교회소개", "말씀나눔", "예배안내", "공동체", "선교사역", "커뮤니티"]);
  assert.ok(seed.menus.length <= 7, "대메뉴는 최대 7개");
});

test("말씀나눔 기본 하위 메뉴: 주일예배·오후예배·수요예배, 게시판 sermon 사용", () => {
  const m = seed.menus.find((x) => x.id === "sermon")!;
  assert.deepEqual(m.children!.map((c) => c.label), ["주일예배", "오후예배", "수요예배"]);
  assert.deepEqual(m.children!.map((c) => c.href), ["/sermon?s=sunday", "/sermon?s=afternoon", "/sermon?s=wednesday"]);
  assert.ok(seed.boards.includes("sermon") && seed.boards.length <= 5, "게시판은 최대 5개");
  assert.ok(BOARD_IDS.includes("sermon"));
  assert.match(read("scripts/use-church.mjs"), /"story", "sermon"\]/, "설정 검사 스크립트의 게시판 목록도 같아야 한다");
  assert.equal(BOARD_TITLES.sermon, "말씀나눔");
  assert.equal(MAX_IMAGES.sermon, 0, "사진 없음");
  assert.equal(PAGE_SIZE.sermon, 12, "4칸 × 3줄");
});

test("예배 구분(하위 메뉴) 추가·삭제: 주소는 /sermon?s=<영문>, 저장 목록이 메뉴가 된다", () => {
  assert.ok(CATEGORY_GROUP_IDS.includes("sermon"));
  const base = seed.menus.find((x) => x.id === "sermon")!.children!;
  assert.deepEqual(itemsFromChildren("sermon", base), [{ label: "주일예배", slug: "sunday" }, { label: "오후예배", slug: "afternoon" }, { label: "수요예배", slug: "wednesday" }]);
  assert.deepEqual(resolveChildren("sermon", base, undefined), base);
  const c = resolveChildren("sermon", base, { items: [{ label: "새벽예배", slug: "dawn" }, { label: "주일예배", slug: "sunday" }] });
  assert.deepEqual(c, [{ label: "새벽예배", href: "/sermon?s=dawn" }, { label: "주일예배", href: "/sermon?s=sunday" }]);
  // 안내 페이지로 오인되지 않는다(글 상세 /sermon/<id> 와 겹치지 않게)
  assert.equal(infoSlug("/sermon/abc123"), undefined);
});

test("페이지 수정 패널: /sermon 에서 예배 구분 추가·색 띠를 고친다(설정 파일에 말씀나눔이 있을 때)", async () => {
  const keys = defsOfPage("/sermon").map((d) => d.key);
  const hasMenu = JSON.parse(read("src/church.config.json")).menus.some((m: { id: string }) => m.id === "sermon");
  if (hasMenu) assert.deepEqual(keys, ["setting:subpages:sermon", "setting:banner:sermon"]);
  else assert.deepEqual(keys, []);
});

test("유튜브 값: 저장 모양, 구분으로 찾는 무늬, 검증", () => {
  const s = { youtube: "https://youtu.be/dQw4w9WgXcQ", scripture: "요 3:16-21", preacher: "홍길동", service: "sunday" };
  assert.deepEqual(decodeSermon(encodeSermon(s)), s);
  assert.ok(encodeSermon(s).includes(serviceLike("sunday").replaceAll("%", "")), "LIKE 무늬가 저장 모양과 맞는다");
  assert.equal(decodeSermon("일반 글"), null);
  assert.equal(decodeSermon(null), null);
  const ok = validateSermon({ ...s, youtube: "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5" }, ["sunday"]);
  assert.ok(ok.ok && ok.value.youtube === "https://youtu.be/dQw4w9WgXcQ", "주소는 영상 번호로 정리해 저장");
  assert.ok(!validateSermon({ ...s, youtube: "https://example.com/x" }, null).ok, "유튜브 아닌 주소는 저장 못 함");
  assert.ok(!validateSermon({ ...s, service: "nope" }, ["sunday"]).ok, "없는 예배 구분");
  assert.ok(!validateSermon({ ...s, service: "A B" }, null).ok);
  assert.ok(!validateSermon({ ...s, preacher: "가".repeat(21) }, null).ok);
  assert.equal(sermonThumb("dQw4w9WgXcQ"), "https://i.ytimg.com/vi/dQw4w9WgXcQ/maxresdefault.jpg");
  assert.equal(sermonThumb("dQw4w9WgXcQ", "hq"), "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
});

test("말씀나눔 글 저장 검사: 제목·날짜·유튜브 필수, 사진 없음", () => {
  const body = encodeSermon({ youtube: "https://youtu.be/dQw4w9WgXcQ", scripture: "시 23:1-6", preacher: "김철수", service: "wednesday" });
  const r = validatePost("sermon", { title: "나의 목자", date: "2026-12-09", body, images: [] });
  assert.ok(r.ok);
  assert.equal(r.ok && r.value.images, undefined);
  assert.ok(!validatePost("sermon", { title: "나의 목자", date: "2026-12-09", body, images: [{ path: "/media/posts/x.webp", alt: "a" }] }).ok, "사진은 붙일 수 없다");
  assert.ok(!validatePost("sermon", { title: "", date: "2026-12-09", body }).ok);
  assert.ok(!validatePost("sermon", { title: "가", date: "2026-12-09", body: "그냥 글" }).ok);
  assert.ok(!validatePost("sermon", { title: "가", date: "2026-12-09", body: encodeSermon({ youtube: "x", scripture: "", preacher: "", service: "sunday" }) }).ok);
});

test("목록 화면: 4칸, 날짜·본문·제목·설교자, 호버 시 어두운 막 + 가운데 재생 단추, 휴대폰은 늘 보임", () => {
  const css = read("app/globals.css");
  assert.match(css, /\.sm-grid \{[^}]*repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.sm-media \{[^}]*aspect-ratio: 16 \/ 9/);
  assert.match(css, /\.sm-media::after \{[^}]*rgba\(0, 0, 0, \.38\)[^}]*opacity: 0/);
  assert.match(css, /\.sm-card:hover \.sm-play[^{]*\{ opacity: 1/);
  assert.match(css, /\.sm-card:hover \.sm-media::after[^{]*\{ opacity: 1/);
  assert.match(css, /@media \(hover: none\) \{ \.sm-play \{ opacity: 1/);
  assert.match(css, /prefers-reduced-motion: reduce\) \{ \.sm-card, \.sm-media::after, \.sm-play \{ transition: none/);
  const grid = read("components/site/sermon-grid.tsx");
  for (const k of ["sm-date", "sm-tag", "sm-title", "sm-preacher", "sm-play"]) assert.ok(grid.includes(k), k);
  const thumb = read("components/site/sermon-thumb.tsx");
  assert.match(thumb, /onError/, "큰 썸네일이 없으면 작은 것으로");
});

test("게시판 화면 연결: 말씀나눔은 ?s= 구분으로 걸러 보이고, 비면 '준비 중입니다.'", () => {
  const page = read("app/[board]/page.tsx");
  assert.match(page, /SermonGrid/);
  assert.match(page, /"준비 중입니다\."/);
  assert.match(page, /listPosts\(board, pageNo, year, size, service, q\)/);
  assert.match(read("src/db/posts.ts"), /serviceLike\(service\)/);
});

test("카드의 재생 단추를 누르면 상세 화면에서 바로 재생된다(?play=1 → 유튜브 autoplay)", async () => {
  const { youtubeEmbed } = await import("../src/lib/youtube");
  assert.ok(!youtubeEmbed("dQw4w9WgXcQ").includes("autoplay"), "기본은 자동 재생 없음");
  assert.match(youtubeEmbed("dQw4w9WgXcQ", true), /autoplay=1/);
  assert.match(read("components/site/sermon-grid.tsx"), /\/sermon\/\$\{r\.id\}\?play=1/);
  const d = read("app/[board]/[id]/page.tsx");
  assert.match(d, /youtubeEmbed\(vid, play === "1"\)/);
  assert.match(d, /allow="autoplay;/, "다른 출처 영상은 allow=autoplay 가 있어야 한다");
  assert.ok(!/\/sermon\/\$\{(older|newer)\.id\}\?play/.test(d), "이전/다음 영상 링크는 자동 재생하지 않는다");
});

test("검색(자동 필터링): 제목·본문·설교자·날짜, 띄어쓰기·대소문자 무시, 낱말은 모두 포함", async () => {
  const { sermonMatches } = await import("../src/lib/sermon");
  const row = { title: "갈등을 넘어 화평의 길을 걷다", date: "2026-12-06", body: encodeSermon({ youtube: "https://youtu.be/dQw4w9WgXcQ", scripture: "행 15:1-5", preacher: "홍길동", service: "sunday" }) };
  for (const q of ["", "화평", "행15:1", "행 15", "홍길동", "홍길", "2026-12", "2026년 12월", "12월 6일", "12월6일", "화평 홍길동"]) assert.ok(sermonMatches(q, row), q);
  for (const q of ["김철수", "youtu", "sunday", "dQw4", "11월", "화평 김철수"]) assert.ok(!sermonMatches(q, row), `${q}는 유튜브 주소·구분 값에는 일치하지 않는다`);
  assert.ok(sermonMatches("ABC", { title: "abc", date: "2026-01-01", body: null }));
});

test("검색 연결: 주소 ?q=, 0.3초 뒤 자동, 구분·연도 유지, 쪽은 1쪽으로, 결과 없음 안내", () => {
  const s = read("components/site/sermon-search.tsx");
  assert.match(s, /setTimeout\(.*300\)|, 300\)/s);
  assert.match(s, /next\.delete\("page"\)/);
  assert.match(s, /type="search"/);
  assert.match(s, /aria-live="polite"/);
  const page = read("app/[board]/page.tsx");
  assert.match(page, /<SermonSearch /);
  assert.match(page, /pathname=\{tabPath\}/, "탭 강조는 검색어 없는 주소로");
  assert.match(page, /검색 결과가 없습니다\./);
  assert.match(read("src/db/posts.ts"), /sermonMatches\(needle/);
});

test("절기구분(선택): 기본 8개 + 직접 입력, 저장·검색·표시", async () => {
  const { DEFAULT_SEASONS, seasonOptions, sermonMatches } = await import("../src/lib/sermon");
  assert.deepEqual(DEFAULT_SEASONS, ["신년주일", "종려주일", "부활주일", "맥추감사주일", "추수감사주일", "성탄주일", "성탄절", "송구영신예배"]);
  assert.deepEqual(seasonOptions(["부활주일", "창립기념주일", " ", "창립기념주일"]), [...DEFAULT_SEASONS, "창립기념주일"], "이미 쓴 절기는 중복 없이 뒤에 붙는다");
  const base = { youtube: "https://youtu.be/dQw4w9WgXcQ", scripture: "", preacher: "", service: "sunday" };
  assert.ok(!encodeSermon(base).includes("season"), "비우면 저장하지 않는다(선택)");
  assert.equal(decodeSermon(encodeSermon(base))?.season, undefined);
  const withSeason = { ...base, season: " 창립기념주일 " };
  assert.equal(decodeSermon(encodeSermon(withSeason))?.season, "창립기념주일");
  assert.ok(encodeSermon(withSeason).includes(serviceLike("sunday").replaceAll("%", "")), "예배 구분으로 찾는 무늬는 그대로");
  const ok = validateSermon(withSeason, ["sunday"]);
  assert.ok(ok.ok && ok.value.season === "창립기념주일");
  assert.ok(validateSermon(base, ["sunday"]).ok, "절기 없이도 저장된다");
  assert.ok(!validateSermon({ ...base, season: "가".repeat(21) }, null).ok);
  assert.ok(!validateSermon({ ...base, season: '나"쁜' }, null).ok);
  const row = { title: "감사", date: "2026-11-22", body: encodeSermon({ ...base, season: "추수감사주일" }) };
  assert.ok(sermonMatches("추수감사", row));
  assert.ok(!sermonMatches("부활", row));
  // 입력 칸: 콤보(datalist)는 절기구분에만, 예배구분은 메뉴 목록 선택(select)만
  const f = read("components/admin/post-form.tsx");
  assert.match(f, /<ComboInput /);
  assert.ok(!f.includes("<datalist"), "브라우저 기본 datalist 는 값이 있으면 일치 항목만 보여 쓰지 않는다");
  assert.match(f, /<select value=\{sm\.service\}/);
  assert.ok(f.indexOf("<label>예배 구분") < f.indexOf("pf-season-lab") && f.indexOf("pf-season-lab") < f.indexOf("<label>본문(성경 구절"), "예배 구분 바로 밑, 본문 위");
  assert.match(read("components/site/sermon-grid.tsx"), /sm-season/);
});

test("콤보 상자: 값이 있어도 화살표·칸을 누르면 항상 전체 목록, 키보드·바깥 클릭 지원", () => {
  const c = read("components/admin/combo-input.tsx");
  assert.match(c, /options\.map\(\(o, i\)/, "목록은 값과 상관없이 options 전체");
  assert.ok(!/options\.filter/.test(c), "입력값으로 목록을 줄이지 않는다");
  assert.match(c, /className="combo-btn"/);
  assert.match(c, /onFocus=\{\(\) => \{ if \(!open\) show\(\); \}\}/);
  for (const k of ["ArrowDown", "ArrowUp", "Enter", "Escape", "pointerdown"]) assert.ok(c.includes(k), k);
  assert.match(c, /role="combobox"/);
  assert.match(c, /aria-selected/);
});
