import assert from "node:assert/strict";
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { checkReady, PLACEHOLDER } from "../scripts/lib/guard.mjs";
import { commitAll, git, initRepo, makeTemplate, tmp, write } from "./helpers-git";

function setup() {
  const base = tmp(), tpl = join(base, "tpl"), church = join(base, "교회 폴더");
  makeTemplate(tpl);
  initRepo(church);
  git(church, "submodule", "add", "-q", tpl, "vendor/template");
  write(church, "church.config.json", '{ "id": "hope" }\n');
  write(church, "seeds/seed.json", '{ "settings": {} }\n');
  commitAll(church);
  const sub = join(church, "vendor/template"), configPath = join(church, "church.config.json");
  git(sub, "config", "user.name", "t"); git(sub, "config", "user.email", "t@example.org");
  return { tpl, church, sub, configPath, check: () => checkReady({ templateRoot: sub, configPath }) };
}

test("깨끗한 태그 고정 상태는 통과", () => assert.deepEqual(setup().check(), []));

test("서브모듈이 아니면 검사하지 않음", () => {
  const { tpl, configPath } = setup();
  write(tpl, "app/new.txt", "x");
  assert.deepEqual(checkReady({ templateRoot: tpl, configPath }), []);
});

test("태그가 아닌 커밋은 거절", () => {
  const { sub, church, check } = setup();
  write(sub, "app/code.txt", "two\n"); commitAll(sub); commitAll(church);
  assert.match(check().join("\n"), /태그/);
});

test("태그를 바꾸고 교회 저장소에 커밋하지 않으면 거절", () => {
  const { sub, check } = setup();
  write(sub, "app/code.txt", "two\n"); commitAll(sub); git(sub, "tag", "v1.0.1");
  assert.match(check().join("\n"), /커밋/);
});

test("다른 컴퓨터에서 올린 버전을 받은 경우의 명령을 먼저 안내한다(옛 버전을 기록하지 않게)", () => {
  const { sub, church, check } = setup();
  const old = git(sub, "rev-parse", "HEAD");
  write(sub, "app/code.txt", "two\n"); commitAll(sub); git(sub, "tag", "v1.0.1"); commitAll(church);
  git(sub, "checkout", "-q", old);
  const out = check().join("\n");
  assert.match(out, /git submodule update --init/);
  assert.ok(out.indexOf("git submodule update --init") < out.indexOf("git add"), out);
});

test("템플릿 파일 수정·추가는 거절", () => {
  const a = setup(); appendFileSync(join(a.sub, "app/code.txt"), "x");
  assert.match(a.check().join("\n"), /템플릿.*(수정|추가).*app\/code\.txt/);
  const b = setup(); write(b.sub, "app/added.txt", "x");
  assert.match(b.check().join("\n"), /app\/added\.txt/);
});

test("무시 목록의 생성 파일은 통과", () => {
  const { sub, check } = setup();
  write(sub, "ignored.txt", "x");
  assert.deepEqual(check(), []);
});

test("(입력 필요)가 설정이나 시드에 남으면 파일:줄과 함께 거절", () => {
  const { church, check } = setup();
  write(church, "church.config.json", `{\n "tagline": "${PLACEHOLDER}"\n}\n`);
  write(church, "seeds/seed.json", `{\n\n "x": "${PLACEHOLDER}" }\n`);
  const out = check().join("\n");
  assert.match(out, /church\.config\.json:2/);
  assert.match(out, /seed\.json:3/);
});

test("깨진 설정 JSON은 파일 이름이 담긴 한 문장", () => {
  const { church, check } = setup();
  write(church, "church.config.json", "{ oops");
  const p = check();
  assert.equal(p.length, 1);
  assert.match(p[0], /church\.config\.json.*JSON/);
});
