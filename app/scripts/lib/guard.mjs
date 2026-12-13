// 원격에 손대기 전 검사(docs/11 §4.2). 템플릿이 교회 저장소의 서브모듈일 때만 적용하며 우회 옵션은 없다.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import path from "node:path";

export const PLACEHOLDER = "(입력 필요)";
export const RELEASE_TAG = /^v\d+\.\d+\.\d+$/;

const git = (cwd, ...args) => execFileSync("git", ["-c", "core.quotepath=false", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trimEnd();

/** 문제마다 이유와 고치는 방법을 담은 문장. 빈 배열이면 통과 */
export function checkReady({ templateRoot, configPath, seedPaths = [] }) {
  const root = realpathSync(templateRoot);
  const superRoot = git(root, "rev-parse", "--show-superproject-working-tree");
  if (!superRoot) return [];
  const rel = path.relative(realpathSync(superRoot), root);
  const problems = [];

  const head = git(root, "rev-parse", "HEAD");
  if (!git(root, "tag", "--points-at", "HEAD").split("\n").some((t) => RELEASE_TAG.test(t)))
    problems.push(`템플릿이 릴리스 태그가 아닌 커밋에 있습니다. 'git -C ${rel} checkout vX.Y.Z' 로 태그에 맞추세요.`);
  const recorded = git(superRoot, "ls-tree", "HEAD", "--", rel).split(/\s+/)[2];
  if (recorded !== head)
    problems.push(`교회 저장소에 기록된 템플릿 버전과 지금 버전이 다릅니다. 다른 컴퓨터에서 올린 버전을 받은 것이면 'git submodule update --init', 이 컴퓨터에서 버전을 바꾼 것이면 'git add ${rel}' 후 커밋하세요.`);
  const dirty = git(root, "status", "--porcelain", "--untracked-files=all");
  if (dirty)
    problems.push(`템플릿 폴더에 수정하거나 추가한 파일이 있습니다: ${dirty.split("\n").slice(0, 5).map((l) => l.slice(3)).join(", ")}. 'git -C ${rel} status' 로 확인해 되돌리세요(수정은 템플릿 저장소에서).`);

  const cfg = path.resolve(configPath);
  const files = [...new Set([cfg, path.join(path.dirname(cfg), "seeds", "seed.json"), ...seedPaths.map((p) => path.resolve(p))])];
  for (const f of files) {
    if (!existsSync(f)) continue;
    const text = readFileSync(f, "utf8"), name = path.relative(path.dirname(cfg), f);
    try { JSON.parse(text); } catch (e) { problems.push(`${name}의 JSON 형식이 깨졌습니다: ${e.message.replaceAll("\n", " ")}`); continue; }
    const lines = text.split("\n").flatMap((l, i) => (l.includes(PLACEHOLDER) ? [`${name}:${i + 1}`] : []));
    if (lines.length) problems.push(`${PLACEHOLDER} 칸이 남아 있습니다: ${lines.join(", ")}. 값을 채우거나 항목을 지우세요.`);
  }
  return problems;
}

export function assertReady(args) {
  const problems = checkReady(args);
  if (!problems.length) return;
  console.error(`❌ 원격에는 아무것도 하지 않았습니다.\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
