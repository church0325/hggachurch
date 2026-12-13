import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { allDefs, defsOfPage, getDef } from "../src/content/registry";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("홈 인사말과 교회소개 인사말: 저장 위치·화면·패널이 모두 별개", () => {
  const home = getDef("setting:home-greeting")!, about = getDef("setting:greeting")!;
  assert.ok(home && about);
  assert.notDeepEqual(home.storage, about.storage);
  assert.deepEqual(home.storage, { kind: "setting", key: "home-greeting" });
  assert.deepEqual(about.storage, { kind: "setting", key: "greeting" });
  assert.equal(home.pagePath, "/");
  assert.equal(about.pagePath, "/about");
  assert.ok(!home.alsoOn?.length && !about.alsoOn?.length, "다른 화면에 함께 보이지 않는다(alsoOn 없음)");
  assert.deepEqual(home.fields.map((f) => f.name), about.fields.map((f) => f.name), "입력 칸 구성은 같다");
  assert.equal(allDefs().filter((d) => d.storage.kind === "setting" && /greeting/.test(d.storage.key)).length, 2);
  assert.ok(defsOfPage("/").some((d) => d.key === "setting:home-greeting") && !defsOfPage("/").some((d) => d.key === "setting:greeting"));
  assert.ok(defsOfPage("/about").some((d) => d.key === "setting:greeting") && !defsOfPage("/about").some((d) => d.key === "setting:home-greeting"));
});

test("화면 코드: 홈은 home-greeting 패널, 교회소개는 greeting 패널만 연결한다", () => {
  const home = read("app/page.tsx"), about = read("app/about/page.tsx");
  assert.match(home, /data-edit="setting:home-greeting"/);
  assert.doesNotMatch(home, /data-edit="setting:greeting"/);
  assert.match(about, /data-edit="setting:greeting"/);
  assert.doesNotMatch(about, /home-greeting/);
});

test("시드: 새 교회는 두 인사말을 각각 따로 가지고 시작한다", () => {
  for (const s of ["_example", "_example2"]) {
    const seed = JSON.parse(readFileSync(new URL(`../../seeds/${s}/seed.json`, import.meta.url), "utf8")).settings;
    assert.ok(seed.greeting && seed["home-greeting"], s);
    assert.notEqual(seed.greeting, seed["home-greeting"]);
  }
});
