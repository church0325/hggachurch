import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const tsx = readFileSync(new URL("../app/worship/page.tsx", import.meta.url), "utf8");

test("예배 시간 화면: 선교 구역과 같은 카드 디자인(배지·구분선·장식 띠), 편집 위치는 그대로", () => {
  for (const c of ["of-info", "of-cards", "of-card", "of-badge", "of-band"]) assert.match(tsx, new RegExp(c), c);
  assert.match(tsx, /from "\.\.\/\.\.\/components\/site\/of-parts"/);
  assert.match(tsx, /data-edit="list:worship"/);
  assert.match(tsx, /data-edit="list:ministries"/);
  assert.match(tsx, /data-edit-field="noticeBody noticeTitle"/);
  assert.match(tsx, /부서별 모임/);
  assert.match(tsx, /ws-list/, "표 대신 목록(좁은 화면에서 글자가 꺾이지 않게)");
  assert.ok(!/SimpleTable/.test(tsx));
});
