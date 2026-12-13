import assert from "node:assert/strict";
import { test } from "node:test";
import { afterFailure, afterSuccess, isLocked, LOCK_MINUTES, MAX_FAILS, minutesLeft, worstCaseDays } from "../src/lib/auth/lockout";
import { checkPin, hashPin, INITIAL_PIN, weakPinReason } from "../src/lib/auth/pin";

test("PIN 해시: 맞는 번호만 통과, 같은 번호도 해시는 매번 다름", async () => {
  const a = await hashPin("482913", "pep");
  const b = await hashPin("482913", "pep");
  assert.notEqual(a, b);
  assert.equal(await checkPin("482913", a, "pep"), true);
  assert.equal(await checkPin("482914", a, "pep"), false);
  assert.equal(await checkPin("482913", a, "other-pepper"), false);
});

test("초기 상태(해시 없음)는 000000만 통과", async () => {
  assert.equal(await checkPin(INITIAL_PIN, null, "pep"), true);
  assert.equal(await checkPin("111111", null, "pep"), false);
});

test("깨진 저장값은 거부", async () => {
  assert.equal(await checkPin("482913", "garbage", "pep"), false);
});

test("약한 PIN 거부", () => {
  for (const p of ["000000", "111111", "123456", "654321", "12345", "abcdef", "1234567"]) assert.notEqual(weakPinReason(p), null, p);
  for (const p of ["482913", "135790", "908172"]) assert.equal(weakPinReason(p), null, p);
});

test("잠금: 4번 실패는 잠기지 않고 5번째에 15분 잠금", () => {
  const now = Date.parse("2026-12-03T00:00:00Z");
  let s = afterSuccess();
  for (let i = 1; i < MAX_FAILS; i++) { s = afterFailure(s, now); assert.equal(isLocked(s, now), false); assert.equal(s.pinFails, i); }
  s = afterFailure(s, now);
  assert.equal(isLocked(s, now), true);
  assert.equal(s.pinFails, 0);
  assert.equal(minutesLeft(s, now), LOCK_MINUTES);
  assert.equal(isLocked(s, now + LOCK_MINUTES * 60_000 + 1), false);
});

test("성공하면 실패 횟수와 잠금 해제", () => {
  assert.deepEqual(afterSuccess(), { pinFails: 0, lockedUntil: null });
});

test("전수 조사 최악 일수 약 2083일", () => {
  assert.equal(Math.round(worstCaseDays()), 2083);
});
