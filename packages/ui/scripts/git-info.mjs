import { execSync } from "node:child_process";

function git(args, fallback, cwd) {
  try {
    return execSync(`git ${args}`, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return fallback;
  }
}

/**
 * Capture git/build metadata of the checkout in `cwd`, by default the current directory.
 * Returns plain JSON-serialisable values suitable for Vite `define`.
 */
export function gitInfo(cwd = process.cwd()) {
  const commit = git("rev-parse --short HEAD", "", cwd);
  const tag = git("describe --tags --abbrev=0", "", cwd);
  const dirty = git("status --porcelain", "", cwd).length > 0;
  return {
    commit,
    tag,
    dirty,
    date: new Date().toISOString(),
  };
}
