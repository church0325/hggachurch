import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { cleanHref, infoHref, infoSlug, visibleMenus } from "../src/church";
import { defsOfPage, getDef } from "../src/content/registry";

const hrefs = () => visibleMenus().flatMap((m) => [m.href, ...(m.children ?? []).map((c) => c.href)]);

test("메뉴에 있는 안내 페이지는 /p/ 없는 주소를 쓴다", () => {
  assert.ok(hrefs().includes("/fellowship/kids") && hrefs().includes("/mission/abroad"));
  assert.ok(!hrefs().some((h) => h.startsWith("/p/")), "메뉴 주소에 /p/ 가 남지 않는다");
  assert.equal(cleanHref("/p/fellowship/kids"), "/fellowship/kids");
  assert.equal(cleanHref("/p/not/in-menu"), "/p/not/in-menu", "메뉴에 없는 안내 페이지는 그대로");
  assert.equal(cleanHref("/about"), "/about");
  assert.equal(infoHref("mission/abroad"), "/mission/abroad");
  assert.equal(infoHref("not/in-menu"), "/p/not/in-menu");
});

test("새 주소가 안내 페이지인지 가려낸다(전용 화면·게시글은 아니다)", () => {
  assert.equal(infoSlug("/fellowship/kids"), "fellowship/kids");
  for (const p of ["/about/staff", "/worship/offering", "/news/abc123", "/p/fellowship/kids"]) assert.equal(infoSlug(p), undefined, p);
});

test("편집 패널: 새 주소와 옛 주소에서 같은 항목이 열린다", () => {
  const keys = ["setting:subpages:fellowship", "setting:page:fellowship/kids", "setting:banner:fellowship"];
  assert.deepEqual(defsOfPage("/fellowship/kids").map((d) => d.key), keys);
  assert.deepEqual(defsOfPage("/p/fellowship/kids").map((d) => d.key), keys);
  assert.equal(getDef("setting:page:fellowship/kids")!.pagePath, "/fellowship/kids");
  assert.ok(!defsOfPage("/about/staff").some((d) => d.key.startsWith("setting:page:")));
});

test("게시글 주소 자리에서 안내 페이지를 먼저 확인하고, 옛 주소는 새 주소로 보낸다", () => {
  const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.match(read("../app/[board]/[id]/page.tsx"), /infoSlug\(`\/\$\{board\}\/\$\{id\}`\)/);
  assert.match(read("../app/p/[...slug]/page.tsx"), /permanentRedirect\(/);
  assert.ok(existsSync(new URL("../components/site/info-page.tsx", import.meta.url)));
});
