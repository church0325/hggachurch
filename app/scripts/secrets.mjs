// 비밀값(PIN_PEPPER·SESSION_SECRET·VAPID 키)을 한 번만 만든다. 다시 만들면 기존 PIN·로그인이 모두 무효가 된다.
//   node scripts/secrets.mjs local     → .env.local 에 없는 값만 채운다(에뮬레이터용)
//   node scripts/secrets.mjs print     → 새 값을 화면에 출력한다(Secret Manager 에 직접 등록할 때)
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { appDir } from "./lib/env.mjs";
import { generateVapid } from "./lib/vapid.mjs";

const cfg = JSON.parse(readFileSync(resolve(appDir, "src/church.config.json"), "utf8"));
const wantVapid = cfg.features?.push === true;
const fresh = () => ({ SESSION_SECRET: randomBytes(32).toString("hex"), PIN_PEPPER: randomBytes(32).toString("hex"), ...(wantVapid ? generateVapid() : {}) });

if (process.argv[2] === "print") {
  for (const [k, v] of Object.entries(fresh())) console.log(`${k}=${v}`);
} else if (process.argv[2] === "local") {
  const f = resolve(appDir, ".env.local");
  if (!existsSync(f)) writeFileSync(f, "");
  const have = readFileSync(f, "utf8");
  const lines = [];
  if (!/^FIRESTORE_EMULATOR_HOST=/m.test(have)) lines.push("FIRESTORE_EMULATOR_HOST=127.0.0.1:8080", "FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199", "STORAGE_EMULATOR_HOST=http://127.0.0.1:9199", "FIREBASE_PROJECT=hggachurch", "GOOGLE_CLOUD_PROJECT=hggachurch");
  for (const [k, v] of Object.entries(fresh())) if (!new RegExp(`^${k}=`, "m").test(have)) lines.push(`${k}=${v}`);
  if (lines.length) { appendFileSync(f, (have && !have.endsWith("\n") ? "\n" : "") + lines.join("\n") + "\n"); console.log(`.env.local 에 ${lines.length}줄 추가`); } else console.log(".env.local 은 이미 준비돼 있습니다");
} else {
  console.error("사용: node scripts/secrets.mjs local|print"); process.exit(1);
}
