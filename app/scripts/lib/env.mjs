// 운영 스크립트 공통: .env.local 을 읽고(없으면 무시) 어느 Firebase 프로젝트·에뮬레이터를 쓰는지 알린다.
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const appDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const CONFIG_PATH = resolve(appDir, "src/church.config.json");

export function loadEnv() {
  for (const name of [".env.local"]) {
    const f = resolve(appDir, name);
    if (!existsSync(f)) continue;
    for (const line of readFileSync(f, "utf8").split("\n")) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
    }
  }
  process.env.FIREBASE_PROJECT ??= process.env.GOOGLE_CLOUD_PROJECT ?? "hggachurch";
  process.env.GOOGLE_CLOUD_PROJECT ??= process.env.FIREBASE_PROJECT;
}

/** 에뮬레이터 대상이면 그렇다고, 아니면 진짜 프로젝트임을 알린다 */
export function describeTarget() {
  const emu = process.env.FIRESTORE_EMULATOR_HOST;
  return emu ? `에뮬레이터(${emu})` : `실서비스 Firebase 프로젝트 '${process.env.FIREBASE_PROJECT}'`;
}

export const isEmulator = () => !!process.env.FIRESTORE_EMULATOR_HOST;
