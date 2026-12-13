import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

test("404 화면: 루트 not-found가 그림·안내·홈 단추를 보이고 그림 파일이 있다", () => {
  assert.ok(existsSync(new URL("../public/images/404-error-page.webp", import.meta.url)));
  const tsx = read("app/not-found.tsx");
  assert.match(tsx, /\/images\/404-error-page\.webp/);
  assert.match(tsx, /alt="[^"]{10,}"/, "그림 설명(alt) 필수");
  assert.match(tsx, /<h1/);
  assert.match(tsx, /href="\/"/);
  assert.match(tsx, /export const metadata/);
});
