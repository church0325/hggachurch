import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", ["-c", "protocol.file.allow=always", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false", ...args], { cwd, encoding: "utf8", stdio: "pipe" }).trim();

export const write = (root: string, rel: string, text: string) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), text);
};

export const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), "church-m6-")));

export function initRepo(dir: string) {
  mkdirSync(dir, { recursive: true });
  git(dir, "init", "-q", "-b", "main");
  git(dir, "config", "user.name", "t");
  git(dir, "config", "user.email", "t@example.org");
}

export const commitAll = (dir: string, msg = "c") => { git(dir, "add", "-A"); git(dir, "commit", "-q", "--allow-empty", "-m", msg); };

/** 실제 예시 설정·빈 뼈대를 담은 시험용 템플릿 저장소 */
export function makeTemplate(root: string, tags: string[] = ["v1.0.0"]) {
  initRepo(root);
  write(root, ".gitignore", "ignored.txt\n");
  write(root, "app/code.txt", "one\n");
  for (const rel of ["seeds/_example/church.config.json", "seeds/_skeleton/seed.json"]) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    try { cpSync(new URL(`../../${rel}`, import.meta.url), join(root, rel)); } catch {}
  }
  commitAll(root);
  for (const t of tags) git(root, "tag", t);
}
