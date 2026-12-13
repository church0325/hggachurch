/** 6자리 PIN 해시 (PBKDF2-SHA256 100k회, Workers·Node 공용). 요청당 CPU 약 54ms(docs/04 S4) */
import { safeEqual, toHex } from "./crypto";

const encoder = new TextEncoder();
const ITERATIONS = 100_000; // Workers PBKDF2 상한
export const INITIAL_PIN = "000000";
export const PIN_PATTERN = /^\d{6}$/;

const fromHex = (hex: string) => new Uint8Array((hex.match(/../g) ?? []).map((h) => Number.parseInt(h, 16)));

async function derive(pin: string, salt: Uint8Array, pepper: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(`${pepper}:${pin}`), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations: ITERATIONS },
    key,
    256,
  );
  return toHex(bits);
}

export async function hashPin(pin: string, pepper: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${toHex(salt)}$${await derive(pin, salt, pepper)}`;
}

/** stored가 비어 있으면 초기 PIN(000000) 상태. 어느 쪽이든 해시 계산 시간을 비슷하게 맞춘다 */
export async function checkPin(pin: string, stored: string | null, pepper: string): Promise<boolean> {
  if (!stored) {
    await derive(pin, new Uint8Array(16), pepper);
    return pin === INITIAL_PIN;
  }
  const [kind, saltHex, hash] = stored.split("$");
  if (kind !== "pbkdf2" || !saltHex || !hash) return false;
  return safeEqual(await derive(pin, fromHex(saltHex), pepper), hash);
}

/** 새 PIN으로 쓸 수 없는 값: 초기값, 같은 숫자 반복, 연속 숫자 */
export function weakPinReason(pin: string): string | null {
  if (!PIN_PATTERN.test(pin)) return "숫자 6자리여야 합니다";
  if (pin === INITIAL_PIN) return "초기 번호는 쓸 수 없습니다";
  if (/^(\d)\1{5}$/.test(pin)) return "같은 숫자를 반복할 수 없습니다";
  if ("0123456789".includes(pin) || "9876543210".includes(pin)) return "연속된 숫자는 쓸 수 없습니다";
  return null;
}
