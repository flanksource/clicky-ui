import { mkdir, readFile, realpath, rm, rmdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { setTimeout } from "node:timers/promises";

const maxPolls = 20;

export async function withPackageLock<T>(options: { libraryDir: string; run: () => Promise<T> }): Promise<T> {
  const root = resolve(await realpath(options.libraryDir), ".tmp/package-publications");
  const lock = resolve(root, "build.lock");
  await mkdir(root, { recursive: true });
  let missingOwner = 0;
  let guarded = 0;
  for (;;) {
    try { await mkdir(lock); break; }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    try {
      const owner = await readFile(resolve(lock, "owner.json"), "utf8");
      missingOwner = 0;
      const { pid } = JSON.parse(owner) as { pid: number };
      if (!Number.isInteger(pid) || pid <= 0) throw new Error(`Invalid package build lock: ${lock}`);
      if (!isRunning(pid)) {
        if (await reclaimAbandonedLock({ lock, owner })) { guarded = 0; process.stderr.write(`Reclaimed package build lock left by stopped build ${pid}\n`); continue; }
        if (++guarded > maxPolls) throw new Error(`Package build lock reclaim guard is stale: ${lock}.reclaim. Confirm no build is running before removing it.`);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      if (++missingOwner > maxPolls) throw new Error(`Package build lock has no owner: ${lock}. Confirm no build is running before removing it.`);
    }
    await setTimeout(250);
  }
  try {
    await writeFile(resolve(lock, "owner.json"), JSON.stringify({ pid: process.pid, started: new Date().toISOString() }));
    return await options.run();
  } finally { await rm(lock, { recursive: true, force: true }); }
}

function isRunning(pid: number): boolean {
  try { process.kill(pid, 0); return true; }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ESRCH") return false;
    throw error;
  }
}

// Only one waiter may reclaim at a time, and only while the lock still records the stopped owner it observed,
// so a lock taken by a new build after another waiter's reclaim is never removed.
async function reclaimAbandonedLock(options: { lock: string; owner: string }): Promise<boolean> {
  const guard = `${options.lock}.reclaim`;
  try { await mkdir(guard); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  }
  try {
    const current = await readFile(resolve(options.lock, "owner.json"), "utf8").catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return undefined;
      throw error;
    });
    if (current !== options.owner) return false;
    await rm(options.lock, { recursive: true, force: true });
    return true;
  } finally { await rmdir(guard); }
}
