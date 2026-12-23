import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import * as project from "./project.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as {
  exports: Record<string, unknown>;
  publishConfig: { exports: Record<string, unknown> };
};

/** Static `import`/`export from` specifiers; `import type` and `import()` load nothing up front. */
function staticSpecifiers(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
  return source.statements.flatMap(statement => {
    if (ts.isImportDeclaration(statement) && !statement.importClause?.isTypeOnly) return [(statement.moduleSpecifier as ts.StringLiteral).text];
    if (ts.isExportDeclaration(statement) && !statement.isTypeOnly && statement.moduleSpecifier) return [(statement.moduleSpecifier as ts.StringLiteral).text];
    return [];
  });
}

/** Every source file and package a bundler loads eagerly from `entry`. */
function staticGraph(entry: string): { files: string[]; packages: string[] } {
  const files = new Set<string>();
  const packages = new Set<string>();
  const visit = (file: string) => {
    if (files.has(file)) return;
    if (!existsSync(file)) throw new Error(`Import graph: ${file} does not exist`);
    files.add(file);
    for (const specifier of staticSpecifiers(file)) {
      if (specifier.startsWith(".")) visit(resolve(dirname(file), specifier));
      else packages.add(specifier);
    }
  };
  visit(entry);
  return { files: [...files].map(file => relative(root, file)).sort(), packages: [...packages].sort() };
}

describe("@flanksource/page-runtime/project", () => {
  const graph = staticGraph(resolve(root, "src/project.ts"));

  it("loads the resolver without the module compiler", () => {
    expect(graph.files).toContain("src/sw/resolver.ts");
    expect(graph.files.filter(file => /^src\/sw\/(compiler|compile|candidates|router|link-compiler)\.ts$/.test(file))).toEqual([]);
    expect(graph.packages.filter(name => /^(@mdx-js|sucrase|remark|rehype)([/-]|$)/.test(name))).toEqual([]);
  });

  it("finds the compiler behind ./sw, so the check above can fail", () => {
    const worker = staticGraph(resolve(root, "src/sw/index.ts"));
    expect(worker.files).toContain("src/sw/compiler.ts");
    expect(worker.packages).toEqual(expect.arrayContaining(["@mdx-js/mdx", "sucrase/dist/parser"]));
  });

  it("exports the project-resolution functions the host loads with a page", () => {
    expect(Object.keys(project).sort()).toEqual([
      "DependencyPolicyError", "allowsDependency", "checkPeers", "chooseVersion", "composeFragments", "esmEntries", "permitsNetwork",
      "resolvePage", "resolveSpecifier", "satisfiesVersion", "validateDependencies", "validatePolicy", "validateProfile", "validateVersionRange",
    ]);
  });

  it("is exported by the workspace and the published package", () => {
    expect([manifest.exports["./project"], manifest.publishConfig.exports["./project"]]).toEqual(["./src/project.ts", "./src/project.ts"]);
  });
});
