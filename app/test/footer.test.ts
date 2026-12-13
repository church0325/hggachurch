import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

test("바닥글: 왼쪽 정보 칸에는 교회명을 다시 쓰지 않는다(가운데 브랜드에만)", () => {
  const src = readFileSync(new URL("../components/site/site-footer.tsx", import.meta.url), "utf8");
  const info = src.slice(src.indexOf('className="f-info"'), src.indexOf('className="f-links"'));
  assert.doesNotMatch(info, /\{name\}/);
  assert.match(src, /<p className="f-name">\{name\}<\/p>/);
});
