#!/usr/bin/env node
// 교회 1곳의 Cloudflare 리소스(Worker, D1, R2 2개)를 삭제한다. 되돌릴 수 없다. 시험용 교회 정리에 쓴다.
// 사용: pnpm teardown <church.config.json> --yes   (--yes 없이는 아무것도 지우지 않음)
import path from "node:path";
import { loadChurch, makeTools } from "./lib/cf.mjs";

const args = process.argv.slice(2);
const ctx = loadChurch(args.find((a) => !a.startsWith("--")));
const { ACCOUNT, names, TOKEN } = ctx;
if (!args.includes("--yes")) { console.log(`삭제 대상: Worker ${names.worker}, D1 ${names.db}, R2 ${names.media}, ${names.cache}\n정말 지우려면 --yes 를 붙여 다시 실행하세요.`); process.exit(0); }
const t = makeTools(ctx);
const workerExists = async () => (await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT}/workers/scripts/${names.worker}`, { headers: { Authorization: `Bearer ${TOKEN}` } })).status !== 404;
const emptyBucket = async (b) => {
  let n = 0;
  for (let round = 0; round < 50; round++) {
    const objs = await t.api(`/accounts/${ACCOUNT}/r2/buckets/${b}/objects?per_page=1000`);
    if (!objs.length) break;
    for (const o of objs) { t.wr(["r2", "object", "delete", `${b}/${o.key}`, "--remote"]); n++; }
  }
  return n;
};
try {
  await t.step("1. Worker 삭제", async () => { try { t.wr(["delete", "--name", names.worker, "--force"]); } catch {} if (await workerExists()) throw new Error("Worker가 아직 존재"); return "삭제 확인(API)"; });
  await t.step("2. D1 삭제", async () => { try { t.wr(["d1", "delete", names.db, "-y"]); } catch {} if (await t.findDb()) throw new Error("D1이 아직 존재"); return "삭제 확인(API)"; });
  await t.step("3. R2 버킷 비우기·삭제", async () => {
    const out = [];
    for (const b of [names.media, names.cache]) {
      if (!(await t.bucketNames()).includes(b)) { out.push(`${b}:없음`); continue; }
      const n = await emptyBucket(b); try { t.wr(["r2", "bucket", "delete", b]); } catch {}
      if ((await t.bucketNames()).includes(b)) throw new Error(`${b} 삭제 실패`); out.push(`${b}:객체 ${n}개 삭제`);
    }
    return out.join(" / ");
  });
} catch {}
t.finish("teardown");
