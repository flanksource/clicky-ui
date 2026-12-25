// @vitest-environment node
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import ts from "typescript";
import { expect, it } from "vitest";
import * as entry from "../../comments-gavel-model";

/** The packages `file` and everything it loads at runtime import: type-only imports are erased, so they do not count. */
function runtimePackages(file: string, seen = new Set<string>()): Set<string> {
  const packages = new Set<string>();
  if (seen.has(file)) return packages;
  seen.add(file);
  const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), {
    fileName: file,
    compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, verbatimModuleSyntax: true },
  });
  for (const { fileName: specifier } of ts.preProcessFile(outputText, true, true).importedFiles) {
    if (!specifier.startsWith(".")) {
      packages.add(specifier);
      continue;
    }
    const base = resolve(dirname(file), specifier);
    const target = [`${base}.ts`, `${base}.tsx`, resolve(base, "index.ts")].find((candidate) => existsSync(candidate));
    if (!target) throw new Error(`${file} imports ${specifier}, which does not resolve`);
    for (const found of runtimePackages(target, seen)) packages.add(found);
  }
  return packages;
}

it("offers the comment model to hosts without loading React", () => {
  expect(Object.keys(entry)).toEqual(expect.arrayContaining(["project", "projectNative", "grabberPlugin", "copyContextMarkdown", "writeClipboard", "captureElementContext"]));
  expect([...runtimePackages(resolve(__dirname, "../../comments-gavel-model.ts"))].filter((name) => /^react($|\/|-dom)/.test(name))).toEqual([]);
});
