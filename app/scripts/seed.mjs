// 시드 JSON → Firestore·Cloud Storage. 같은 시드를 여러 번 적용해도 같은 결과(고정 id + 덮어쓰기).
// 사용: pnpm seed [시드파일]   (생략 시 환경변수 SEED_FILE, 그것도 없으면 ../seeds/church/seed.json)
// 대상: .env.local 의 에뮬레이터 설정이 있으면 에뮬레이터, 없으면 실서비스(FIREBASE_PROJECT, gcloud 로그인 필요)
// 설정이 쓰는 /media/site/<이름>.webp 를 시드 폴더 images/<이름> 에서 `site/${name}` 으로 올린다.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { appDir, CONFIG_PATH, describeTarget, loadEnv } from "./lib/env.mjs";

loadEnv();
const { getDb, getMedia } = await import("../src/db/client.ts");
const { applySeed } = await import("../src/lib/seed.ts");

const here = dirname(fileURLToPath(import.meta.url));
const file = resolve(process.argv.slice(2).find((a) => !a.startsWith("--")) ?? process.env.SEED_FILE ?? join(here, "../../seeds/church/seed.json"));
const seed = JSON.parse(readFileSync(file, "utf8"));
const config = JSON.parse(readFileSync(CONFIG_PATH, "utf8"));
const imageDir = join(dirname(file), "images");
const readImage = (name) => (existsSync(join(imageDir, name)) ? new Uint8Array(readFileSync(join(imageDir, name))) : null);

console.log(`시드 적용 대상: ${describeTarget()}`);
const r = await applySeed(await getDb(), await getMedia(), seed, { boards: config.boards, readImage });
console.log(`시드 적용: 문서 ${r.docs}개, 이미지 ${r.uploads}개 (${file}, appDir=${appDir})`);
process.exit(0);
