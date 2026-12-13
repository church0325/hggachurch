import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const tsx = readFileSync(new URL("../app/admin/page.tsx", import.meta.url), "utf8");

test("관리자 홈: 방문자 화면·번호 변경·로그아웃 단추가 머리(AdminHead) 오른쪽에 모여 있고 아래쪽에는 없다", () => {
  const head = tsx.slice(tsx.indexOf("<AdminHead"), tsx.indexOf("</AdminHead>"));
  for (const t of ["방문자 화면 보기", "관리자 번호 변경", "로그아웃", "/admin/change-pin", "action={logout}"]) assert.ok(head.includes(t), t);
  assert.ok(!tsx.slice(tsx.indexOf("</AdminHead>")).match(/로그아웃|번호 변경/), "아래쪽에 중복 단추 금지");
});
