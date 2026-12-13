import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { getDef, defsOfPage } from "../src/content/registry";
import { validateContent } from "../src/content/validate";
import { mapEmbedUrl } from "../src/text";
import { shuttleRows } from "../src/lib/shuttle";
import { ICONS, transitIcon } from "../src/lib/quick-icon";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

test("지도 주소: 입력한 퍼가기 주소가 우선, 없으면 교회 주소로 만들고 우편번호는 뺀다", () => {
  const embed = "https://www.google.com/maps/embed?pb=!1m18";
  assert.equal(mapEmbedUrl("가상시 가상로 1", embed), embed);
  const u = new URL(mapEmbedUrl("24274 가상시 가상로 1 (가상동)")!);
  assert.equal(u.origin + u.pathname, "https://www.google.com/maps");
  assert.equal(u.searchParams.get("q"), "가상시 가상로 1 (가상동)");
  assert.equal(u.searchParams.get("output"), "embed");
  assert.equal(mapEmbedUrl("(24274) 가상시", undefined) !== null, true);
  assert.equal(new URL(mapEmbedUrl("(24274) 가상시")!).searchParams.get("q"), "가상시");
  assert.equal(mapEmbedUrl("", undefined), null);
  assert.equal(mapEmbedUrl("   ", "https://evil.example/maps/embed?x"), null); // 허용 목록 밖 주소는 버린다
  assert.ok(mapEmbedUrl("가상시", "https://evil.example/x")!.startsWith("https://www.google.com/maps?q="));
});

test("차량 운행표: 순서 번호는 자동, 빈 칸은 '-'", () => {
  const r = shuttleRows({ head: ["장소", "새벽기도회", "주일예배"], rows: [["가상아파트 앞", "04:19", ""], ["가상편의점", "04:21", "09:50"]] });
  assert.deepEqual(r.head, ["순서", "장소", "새벽기도회", "주일예배"]);
  assert.deepEqual(r.rows, [["1", "가상아파트 앞", "04:19", "-"], ["2", "가상편의점", "04:21", "09:50"]]);
  assert.deepEqual(shuttleRows({ head: ["장소"], rows: [] }).rows, []);
});

test("차량운행 편집 항목: 차량 이름 + 열을 늘리고 줄일 수 있는 표", () => {
  const def = getDef("setting:shuttle")!;
  assert.equal(def.pagePath, "/about/location");
  const cars = def.fields[0];
  assert.equal(cars.type, "rows");
  const ok = validateContent(def, { cars: [{ name: " 1호차 ", table: { head: ["장소", "새벽기도회", "수요예배"], rows: [["가상아파트 앞", "04:19", "18:14"]] } }, { name: "2호차" }] });
  assert.ok(ok.ok);
  const v = (ok as { ok: true; value: { cars: { name: string; table?: unknown }[] } }).value;
  assert.equal(v.cars[0].name, "1호차");
  assert.equal(validateContent(def, { cars: [{ table: { head: ["장소"], rows: [] } }] }).ok, false); // 이름 필수
  assert.ok(defsOfPage("/about/location").some((d) => d.key === "setting:shuttle"));
});

test("오시는 길 편집 항목: 주소·전화 칸은 없다(교회 기본 정보 하나만 쓴다)", () => {
  const names = getDef("setting:location")!.fields.map((f) => f.name);
  assert.deepEqual(names, ["mapEmbed", "directionsTitle", "directions"]);
});

test("오시는 길 화면: 약도·차량운행 탭, 약도는 지도+주소 카드, 차량이 없으면 탭을 숨긴다", () => {
  const src = read("../app/about/location/page.tsx");
  assert.match(src, /searchParams/);
  assert.match(src, /className="loc-tabs"/);
  assert.match(src, /tab=shuttle/);
  assert.match(src, /mapEmbedUrl\(/);
  assert.match(src, /className="loc-card"/);
  assert.match(src, /shuttleRows\(/);
  assert.match(src, /cars\.length > 0|hasShuttle/);
  const css = read("../app/globals.css");
  assert.match(css, /\.loc-tabs a\[aria-current="page"\] \{[^}]*background: var\(--primary\)/);
  assert.match(css, /\.car-table[^{]*tbody tr:hover/);
});

test("옛 /shuttle 화면은 오시는 길의 차량운행 탭으로 영구 이동하고, 예시 설정에서 셔틀 메뉴·옵션이 빠졌다", () => {
  const src = read("../app/shuttle/page.tsx");
  assert.match(src, /permanentRedirect\("\/about\/location\?tab=shuttle"\)/);
  assert.doesNotMatch(src, /구현은 M5/);
  for (const s of ["_example", "_example2"]) {
    const cfg = read(`../../seeds/${s}/church.config.json`);
    assert.doesNotMatch(cfg, /shuttle/);
    JSON.parse(cfg);
  }
  assert.ok(existsSync(new URL("../app/shuttle/page.tsx", import.meta.url)));
});

test("교통편 아이콘: 제목 낱말로 고르고, 모르면 위치 핀. 아이콘 모양은 모두 들어 있다", () => {
  const cases: [string, string][] = [["버스", "bus"], ["시내버스 · 마을버스", "bus"], ["자가용", "car"], ["승용차로 오시는 길", "car"], ["지하철", "train-front"], ["전철 1호선", "train-front"], ["KTX", "train-front"], ["도보", "footprints"], ["걸어서", "footprints"], ["주차 안내", "square-parking"], ["기타", "map-pin"], ["", "map-pin"]];
  for (const [title, icon] of cases) { assert.equal(transitIcon(title), icon, title); assert.ok(ICONS[icon as keyof typeof ICONS], icon); }
});

test("교통편 안내: 구역 제목(기본 '교통편 안내', 고칠 수 있음), 항목 제목 앞 아이콘, 주소 카드와 같은 외곽선 카드", () => {
  const def = getDef("setting:location")!;
  assert.equal(def.fields.find((f) => f.name === "directionsTitle")?.type, "text");
  assert.ok(validateContent(def, { directionsTitle: "찾아오시는 방법" }).ok);
  const src = read("../app/about/location/page.tsx");
  assert.match(src, /교통편 안내/);
  assert.match(src, /data-edit-field="directionsTitle"/);
  assert.match(src, /transitIcon\(d\.title\)/);
  assert.match(src, /className="loc-card dir-card"/);
  const css = read("../app/globals.css");
  assert.match(css, /\.loc-card \{[^}]*border: 1px solid var\(--line\)[^}]*border-radius: 18px[^}]*box-shadow/); // 주소 카드의 외곽선
  assert.match(css, /\.dir-item \+ \.dir-item \{[^}]*border-top/);
  assert.match(css, /\.dir-title svg \{[^}]*width: 1\.2em/);
});
