import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { defsOfPage, getDef } from "../src/content/registry";
import { validateContent } from "../src/content/validate";
import { bodyScale, hasPoster, POSTER_ICONS, posterIcon, titleScale } from "../src/lib/poster";
import { ICONS } from "../src/lib/quick-icon";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("편집 항목: 교회소개(글+사진+글꼴) + 표어 포스터(사진만), 홈에서 바로가기 다음·인사말 앞", () => {
  const d = getDef("setting:home-poster")!;
  assert.deepEqual(d.storage, { kind: "setting", key: "home-poster" });
  assert.equal(d.pagePath, "/");
  assert.deepEqual(d.fields.map((f) => f.name), ["introTitle", "introSub", "introIcon", "introItems", "introImage", "introImageAlt", "introFont", "mottoImage", "mottoImageAlt"]);
  assert.equal(d.fields.find((f) => f.name === "mottoImage")?.type, "image", "표어는 사진 입력");
  const keys = defsOfPage("/").map((x) => x.key);
  assert.ok(keys.indexOf("setting:quicklinks") < keys.indexOf("setting:home-poster") && keys.indexOf("setting:home-poster") < keys.indexOf("setting:home-greeting"));
  assert.ok(!defsOfPage("/about").some((x) => x.key === "setting:home-poster"));
});

test("입력 검증: 예시 문장이 칸에 들어가고, 한도를 넘으면 막는다", () => {
  const d = getDef("setting:home-poster")!;
  const ok = validateContent(d, {
    introTitle: "사랑으로 하나되는 교회", introSub: "샘플교회", introFont: "serif",
    introIcon: "church", introItems: [{ text: "방문해 주신 모든 분들 위에 하나님의 평강이 함께하시기를 기원합니다." }, { text: "샘플교회는 가상의 교회입니다." }],
    mottoImage: "/media/site/motto.webp", mottoImageAlt: "함께 자라는 예배 공동체",
  });
  assert.ok(ok.ok);
  assert.ok(!validateContent(d, { introTitle: "가".repeat(41) }).ok, "큰 타이틀 40자");
  assert.ok(!validateContent(d, { introSub: "가".repeat(31) }).ok, "작은 타이틀 30자");
  assert.ok(!validateContent(d, { introItems: [1, 2, 3, 4].map((n) => ({ text: `문단${n}` })) }).ok, "문단 3개까지");
  assert.ok(!validateContent(d, { introItems: [{ text: "가".repeat(101) }] }).ok, "문단 100자");
  assert.ok(!validateContent(d, { introIcon: "nope" }).ok, "없는 아이콘");
  assert.ok(!validateContent(d, { introFont: "comic" }).ok, "없는 글꼴");
  assert.ok(validateContent(d, {}).ok, "모두 비워도 저장(그러면 구역은 안 보임)");
});

test("카드 위 원형 아이콘: 직접 고른 것이 우선, 없으면 글의 낱말로 자동, 모르면 교회", () => {
  assert.equal(posterIcon("사랑으로 하나되는 교회 방문해 주신 모든분들 위에 하나님의 평강이 함께 하시기를 기원합니다."), "church", "교회 낱말이 먼저");
  assert.equal(posterIcon("방문해 주신 모든분들 위에 하나님의 평강이 함께 하시기를 기원합니다."), "heart");
  assert.equal(posterIcon("매일 성경 말씀을 읽습니다"), "book-open");
  assert.equal(posterIcon("세계 선교를 후원합니다"), "globe");
  assert.equal(posterIcon("아무 말", ""), "church");
  assert.equal(posterIcon("교회", "heart"), "heart");
  assert.equal(posterIcon("교회", "없는것"), "church", "모르는 값은 무시하고 자동");
  for (const i of POSTER_ICONS) assert.ok(i.value in ICONS, i.value);
});

test("교회소개 카드는 예배 시간 카드와 같은 구조: 원형 배지 → 제목 → ♥ 구분선 → 소제목 → 줄로 나뉜 내용", () => {
  const c = read("components/site/home-poster.tsx");
  const order = ["of-badge", "poster-title", "<Divider />", "poster-sub", "poster-items"].map((k) => c.indexOf(k));
  assert.ok(order.every((n) => n > 0) && [...order].sort((x, y) => x - y).join() === order.join(), "순서");
  assert.match(c, /import \{ Divider(, Sprig)? \} from "\.\/of-parts"/, "예배 시간 카드와 같은 구분선 부품");
  const css = read("app/globals.css");
  assert.match(css, /\.poster-title \{[^}]*"Noto Serif KR"/, "제목은 명조(예배 시간 카드와 같음)");
  assert.match(css, /\.poster-intro \{[^}]*text-align: center/, "글 가운데 정렬");
  assert.match(css, /\.poster-intro-body \{[^}]*align-items: center[^}]*justify-content: center/, "내용은 띠 위 영역의 가운데");
  assert.match(css, /\.poster-items li \{[^}]*border-top: 1px solid var\(--of-line\)[^}]*white-space: pre-line/, "내용 줄 구분 + 줄바꿈 유지");
  assert.match(css, /\.poster-sub \{[^}]*color: var\(--of\)/, "소제목은 대표 색");
});

test("고정 높이 안에 들어가도록 글자 크기 단계: 길수록, 사진이 있으면 한 단계 작게", () => {
  const short = [{ text: "짧은 글" }], long = [{ text: "가".repeat(100) }, { text: "나".repeat(100) }, { text: "다".repeat(100) }];
  assert.equal(bodyScale(short, false), 1);
  assert.equal(bodyScale(short, true), 2);
  assert.equal(bodyScale(long, false), 3);
  assert.equal(bodyScale(long, true), 3, "최소 크기에서 멈춘다");
  assert.equal(titleScale("사랑으로 하나되는 교회", false), 1);
  assert.equal(titleScale("가".repeat(30), false), 3);
  assert.equal(titleScale("사랑으로 하나되는 교회", true), 1, "짧은 제목은 사진이 있어도 그대로");
});

test("보일 내용이 없으면 구역을 그리지 않는다", () => {
  assert.ok(!hasPoster(null) && !hasPoster({}) && !hasPoster({ introItems: [{ text: " " }] }));
  assert.ok(hasPoster({ introTitle: "제목" }) && hasPoster({ mottoImage: "/media/site/a.webp" }));
});

test("화면·스타일: 바로가기 바로 아래 독립 구역, 40:60, PC 높이 420px 고정, 휴대폰은 쌓기", () => {
  const page = read("app/page.tsx");
  assert.ok(page.indexOf("<QuickLinks") < page.indexOf("<HomePosterSection") && page.indexOf("<HomePosterSection") < page.indexOf('data-edit="setting:home-greeting"'));
  const comp = read("components/site/home-poster.tsx");
  assert.match(comp, /data-edit="setting:home-poster"/);
  assert.match(comp, /poster-intro/);
  assert.match(comp, /poster-motto/);
  const css = read("app/globals.css");
  assert.match(css, /\.poster-grid \{[^}]*height: 420px[^}]*grid-template-columns: 2fr 3fr/);
  assert.match(css, /\.poster-motto img \{[^}]*position: absolute; inset: 0[^}]*width: 100%; height: 100%; object-fit: contain/, "표어 포스터는 고정 높이 칸을 꽉 채운 상자 안에서 비율 유지로 전부 보임(퍼센트 max-height는 칸 높이가 내용에 따라 정해져 무시되어 잘렸다)");
  assert.match(css, /\.poster-motto \{[^}]*position: relative/);
  assert.match(css, /@media \(max-width: 640px\) \{[^@]*\.poster-motto \{ min-height: 0; aspect-ratio: 648 \/ 420; \}/, "휴대폰은 쌓이므로 표어 칸이 PC와 같은 가로형 비율");
  assert.match(css, /@media \(max-width: 900px\) \{[^@]*\.poster-grid \{ height: auto; min-height: 380px; gap: 12px; \}/, "태블릿·좁은 창도 좌우 40:60 유지, 높이 고정은 풀어 글이 잘리지 않음");
  assert.ok(!/@media \(max-width: 900px\) \{[^@]*grid-template-columns: minmax\(0, 1fr\)/.test(css.slice(css.indexOf(".poster-grid {"))), "900px 이하에서도 641px 이상은 쌓지 않는다");
  assert.match(css, /@media \(max-width: 640px\) \{\s*\.poster-grid \{ min-height: 0; grid-template-columns: minmax\(0, 1fr\); \}/, "휴대폰 폭(640px 이하)에서만 위아래로 쌓는다");
  assert.match(css, /\.poster-intro\.f-serif \{ font-family: "Noto Serif KR"/);
});

test("시드: 새 교회는 가상 교회 예시 글로 시작(실제 교회 이름 없음), 표어 사진은 비어 있다", () => {
  const p = JSON.parse(read("../seeds/_example/seed.json")).settings["home-poster"];
  assert.equal(p.introTitle, "사랑으로 하나되는 교회");
  assert.equal(p.introSub, "샘플교회");
  assert.equal(p.mottoImage, undefined);
});

test("비어 있어도 관리자 편집 화면에는 입력 자리가 보이고, 방문자에게는 아무것도 그리지 않는다", () => {
  const c = read("components/site/home-poster.tsx");
  assert.match(c, /editing = false/);
  assert.match(c, /poster-empty/);
  assert.match(c, /: null;/);
  assert.match(read("app/page.tsx"), /editing=\{await isEditMode\(\)\}/);
});

test("홈 인사말은 보일 내용(제목·본문·사진)이 하나도 없으면 빈 구역을 그리지 않는다", () => {
  assert.match(read("app/page.tsx"), /greeting && \(greeting\.title\?\.trim\(\) \|\| greeting\.body\?\.trim\(\) \|\| greeting\.bodyImage \|\| greeting\.photo\)/);
});

test("교회소개 카드 맨 아래에 예배 시간 구역과 같은 대표 색 띠(잎 가지 + 교회 아이콘 + 잎 가지)", () => {
  const c = read("components/site/home-poster.tsx");
  assert.match(c, /import \{ Divider, Sprig \} from "\.\/of-parts"/);
  assert.match(c, /className="of-band poster-band"[^>]*aria-hidden/);
  assert.ok(c.indexOf("poster-intro-body") < c.indexOf("poster-band"), "띠는 내용 아래");
  assert.match(c, /<Sprig className="l" \/>[^]*<LineIcon name=\{icon\} \/>[^]*<Sprig className="r" \/>/);
  const css = read("app/globals.css");
  assert.match(css, /\.poster-band \{[^}]*margin: 10px calc\(-1 \* var\(--px\)\) 0/, "좌우 끝까지");
  assert.match(css, /\.poster-intro \{[^}]*padding: var\(--py\) var\(--px\) 0/, "카드 아래 여백 없이 띠가 붙음");
  assert.match(css, /\.poster-intro \{[^}]*overflow: hidden/, "카드 아래 둥근 모서리로 띠가 잘림");
});

test("표어 포스터 사진 칸에 권장 크기 안내(1296 × 840)가 보인다", () => {
  assert.match(read("src/content/registry.ts"), /name: "mottoImage"[^\n]*hint: "권장 크기: 가로 1296 × 세로 840px/);
  assert.match(read("components/admin/fields.tsx"), /f\.hint && <p className="muted eu-note eu-hint">/);
});

test("편집 패널 1번·8번 항목 이름이 붉은색으로 강조되고 문구가 바뀐다", () => {
  const r = read("src/content/registry.ts");
  assert.match(r, /label: "\(왼쪽\)교회소개 큰 타이틀\(예: 사랑으로 하나되는 교회\)", type: "text", max: 40, accent: true/);
  assert.match(r, /label: "\(오른쪽\)교회 표어 포스터 사진\(칸에 비율 그대로 전부 보임\)", type: "image", maxSide: 2000, accent: true/);
  assert.match(read("components/admin/field-icon.tsx"), /f\.accent \? <span className="eu-accent">/);
  assert.match(read("app/globals.css"), /\.eu-accent \{ color: #b42318; \}/);
});
