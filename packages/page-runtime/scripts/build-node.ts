import { readFile, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";
import { NODE_ENTRIES } from "./node-entries.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(await readFile(resolve(root, "package.json"), "utf8")) as { dependencies: Record<string, string>; peerDependencies: Record<string, string> };
const packages = Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies });
await rm(resolve(root, "dist/node"), { recursive: true, force: true });
await build({
  input: Object.fromEntries(Object.entries(NODE_ENTRIES).map(([name, path]) => [name, resolve(root, path)])),
  platform: "node",
  external: source => source.startsWith("node:") || packages.some(name => source === name || source.startsWith(`${name}/`)),
  output: { dir: resolve(root, "dist/node"), format: "esm", entryFileNames: "[name].mjs", chunkFileNames: "chunks/[name]-[hash].mjs", sourcemap: true },
});
