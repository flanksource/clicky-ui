import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { pnpmInvocation } from "./pnpm.ts";
import { atomicJson, publicationRoot } from "./publish.ts";

/**
 * After a build, a package can register its runtime with a renderer through its own `runtime:install`
 * or `runtime:link` script, so this package stays independent of any renderer. `link` is remembered:
 * every later plain build runs `runtime:link` again, keeping a linked runtime current.
 */
export type RuntimeMode = "install" | "link";

const linkMarker = (libraryDir: string) => resolve(publicationRoot(libraryDir), "runtime-link.json");

export async function runRuntimeScript(options: { libraryDir: string; mode?: RuntimeMode | undefined }): Promise<RuntimeMode | undefined> {
  const { libraryDir } = options;
  const marker = linkMarker(libraryDir);
  const mode = options.mode ?? (existsSync(marker) ? "link" : undefined);
  if (!mode) return undefined;
  const script = `runtime:${mode}`;
  const manifest = JSON.parse(await readFile(resolve(libraryDir, "package.json"), "utf8")) as { name: string; scripts?: Record<string, string> };
  if (!manifest.scripts?.[script]) throw new Error(`${manifest.name} defines no ${script} script; add one that publishes its runtime`);
  const { command, args } = pnpmInvocation(["run", script]);
  await new Promise<void>((done, fail) => {
    const child = spawn(command, args, { cwd: libraryDir, stdio: "inherit" });
    child.once("error", fail);
    child.once("close", (code, signal) => code === 0 ? done() : fail(new Error(`${script} failed: ${signal ?? code}`)));
  });
  if (mode === "link") await atomicJson(marker, { mode, at: new Date().toISOString() });
  else await rm(marker, { force: true });
  return mode;
}
