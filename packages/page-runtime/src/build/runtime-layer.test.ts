import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, expect, it } from "vitest";
import { discoverRuntimeExports, runtimeExportPins } from "./runtime-layer.ts";

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach(root => rmSync(root, { recursive: true, force: true })));

it("discovers public browser exports relative to the owning library", () => {
  const scratch = resolve("../../.tmp");
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(join(scratch, "runtime-exports-"));
  roots.push(root);
  const library = join(root, "node_modules/library");
  const dependency = join(library, "node_modules/widgets");
  mkdirSync(join(library, "dist/runtime"), { recursive: true });
  mkdirSync(join(dependency, "icons"), { recursive: true });
  writeFileSync(join(library, "package.json"), JSON.stringify({ name: "library", version: "1.0.0", exports: "./index.mjs" }));
  writeFileSync(join(library, "index.mjs"), "export const view = true;");
  writeFileSync(join(library, "dist/runtime/importmap.json"), JSON.stringify({ imports: { library: "library@1.0.0/index.mjs" }, scopes: { "library@1.0.0/": { "widgets/mi": "widgets@2.0.0/icons/mi.mjs" } } }));
  writeFileSync(join(dependency, "package.json"), JSON.stringify({ name: "widgets", version: "2.0.0", exports: { "./*": "./icons/*.mjs", "./cli": { node: "./cli.mjs" }, "./private": null } }));
  for (const name of ["mi", "ui", "private"]) writeFileSync(join(dependency, `icons/${name}.mjs`), "export const icon = true;");
  expect(Object.keys(discoverRuntimeExports({ root, library: "library" })).sort()).toEqual(["library", "widgets/mi", "widgets/ui"]);
  expect(runtimeExportPins({ root, library: "library", inherited: {} })).toEqual({ pins: {}, overrides: {} });
  writeFileSync(join(library, "dist/runtime/importmap.json"), JSON.stringify({ imports: {}, scopes: { "library@1.0.0/": { "widgets/mi": "widgets@1.0.0/icons/mi.mjs" } } }));
  expect(runtimeExportPins({ root, library: "library", inherited: {} })).toEqual({ pins: { widgets: "1.0.0" }, overrides: {} });
  expect(runtimeExportPins({ root, library: "library", inherited: { widgets: "2.0.0" } })).toEqual({ pins: {}, overrides: {} });
});

it("pins a matching dependency whose own imports resolve to a different version than the fragment recorded", () => {
  const scratch = resolve("../../.tmp");
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(join(scratch, "runtime-pins-"));
  roots.push(root);
  const library = join(root, "node_modules/library");
  const write = (name: string, version: string, dependencies: Record<string, string> = {}) => {
    const dir = join(library, "node_modules", name);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name, version, exports: "./index.mjs", dependencies }));
    writeFileSync(join(dir, "index.mjs"), "export {};");
  };
  mkdirSync(join(library, "dist/runtime"), { recursive: true });
  writeFileSync(join(library, "package.json"), JSON.stringify({ name: "library", version: "1.0.0", exports: "./index.mjs" }));
  // The install resolved `view` (and the `state` it imports) newer than the fragment's, while `language` kept its version.
  write("language", "6.13.1", { view: "^6.0.0" });
  write("view", "6.44.2", { state: "^6.0.0" });
  write("state", "6.6.0");
  write("styles", "4.0.0");
  // Two packages below the pins legitimately import different `immer` majors.
  write("store", "1.0.0");
  writeFileSync(join(library, "dist/runtime/importmap.json"), JSON.stringify({
    imports: {},
    scopes: {
      "library@1.0.0/": { language: "language@6.13.1/index.mjs", view: "view@6.43.15/index.mjs", styles: "styles@4.0.0/index.mjs" },
      "language@6.13.1/": { view: "view@6.43.15/index.mjs", immer: "immer@9.0.0/index.mjs" },
      "view@6.43.15/": { state: "state@6.5.2/index.mjs" },
      "state@6.5.2/": { immer: "immer@10.1.0/index.mjs" },
    },
  }));
  expect(runtimeExportPins({ root, library: "library", inherited: {} })).toEqual({
    pins: { language: "6.13.1", view: "6.43.15" },
    overrides: {
      "language@6.13.1>view": "6.43.15",
      "language@6.13.1>immer": "9.0.0",
      "view@6.43.15>state": "6.5.2",
      "state@6.5.2>immer": "10.1.0",
    },
  });
});
