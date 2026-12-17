// 한 명령으로 개발 환경 전체를 띄운다: Firestore·Storage 에뮬레이터 + (처음 한 번) 시드 + next dev.
//   npm run dev:all            → http://localhost:3001
//   npm run dev:all -- 3100    → 포트 지정
// 끝낼 때 Ctrl+C. 에뮬레이터 데이터는 emulator-data/ 에 저장했다가 다음 실행 때 다시 불러온다(그래서 시드는 처음 한 번만).
// 데이터를 처음 상태로 되돌리려면 emulator-data/ 폴더를 지우고 다시 실행한다.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const app = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const port = process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? "3001";
const project = process.env.FIREBASE_PROJECT ?? "hggachurch";
const dataDir = resolve(app, "emulator-data");
const fresh = !existsSync(dataDir);

// 에뮬레이터는 Java 21+ 가 필요하다. 기본 Java 가 낮으면 Homebrew 의 openjdk@21 을 찾아 쓴다
const env = { ...process.env };
const brewJdk = "/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home";
if (!env.JAVA_HOME && existsSync(brewJdk)) env.JAVA_HOME = brewJdk;
if (env.JAVA_HOME) env.PATH = `${env.JAVA_HOME}/bin:${env.PATH}`;

const run = (cmd, args) => spawnSync(cmd, args, { cwd: app, env, stdio: "inherit" });
if (run("node", ["scripts/secrets.mjs", "local"]).status !== 0) process.exit(1); // .env.local(에뮬레이터 주소·비밀값) 준비

const inner = `${fresh ? "node --import tsx scripts/seed.mjs && " : ""}next dev -p ${port}`;
const args = ["emulators:exec", "--only", "firestore,storage", "--project", project, ...(fresh ? [] : ["--import", dataDir]), "--export-on-exit", dataDir, inner];
console.log(fresh ? "처음 실행: 에뮬레이터를 켜고 기본 내용을 넣은 뒤 개발 서버를 시작합니다." : "저장된 에뮬레이터 데이터를 불러와 개발 서버를 시작합니다.");
const r = run("npx", ["firebase", ...args]);
process.exit(r.status ?? 0);
