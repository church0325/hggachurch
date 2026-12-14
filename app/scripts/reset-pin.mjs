// 관리자 PIN 을 초기 상태(000000, 첫 로그인 때 변경 강제)로 되돌리고 잠금·로그인 세션을 푼다.
// 사용: pnpm reset-pin
import { describeTarget, loadEnv } from "./lib/env.mjs";

loadEnv();
const { getDb } = await import("../src/db/client.ts");
const { C } = await import("../src/db/schema.ts");

const db = await getDb();
console.log(`대상: ${describeTarget()}`);
if (!(await db.get(C.users, "admin-1"))) { console.error("❌ 관리자 계정이 없습니다. 먼저 pnpm seed 를 실행하세요."); process.exit(1); }
await db.merge(C.users, "admin-1", { pinHash: null, mustChangePin: true, pinFails: 0, lockedUntil: null });
const sessions = await db.list(C.sessions);
if (sessions.length) await db.batch(sessions.map((s) => ({ op: "delete", col: C.sessions, id: s.id })));
console.log(`✅ PIN 을 000000 으로 되돌렸습니다(첫 로그인 때 변경). 로그인 세션 ${sessions.length}개를 지웠습니다.`);
process.exit(0);
