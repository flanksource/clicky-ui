// @vitest-environment node
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const src = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Static `import`/`export from` specifiers; `import type` and `import()` load nothing up front. */
function staticSpecifiers(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, false);
  return source.statements.flatMap((statement) => {
    if (ts.isImportDeclaration(statement) && !statement.importClause?.isTypeOnly)
      return [(statement.moduleSpecifier as ts.StringLiteral).text];
    if (ts.isExportDeclaration(statement) && !statement.isTypeOnly && statement.moduleSpecifier)
      return [(statement.moduleSpecifier as ts.StringLiteral).text];
    return [];
  });
}

function sourceFile(importer: string, specifier: string): string {
  const base = resolve(dirname(importer), specifier);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`];
  const found = candidates.find((path) => existsSync(path) && statSync(path).isFile());
  if (!found) throw new Error(`Import graph: ${importer} imports ${specifier}, which does not resolve`);
  return found;
}

/** Every source file a bundler loads eagerly from `entry`, and who imports each package. */
function staticGraph(entry: string): { files: Set<string>; packages: Map<string, string> } {
  const files = new Set<string>();
  const packages = new Map<string, string>();
  const visit = (file: string) => {
    const name = relative(src, file);
    if (files.has(name)) return;
    files.add(name);
    if (!/\.tsx?$/.test(file)) return;
    for (const specifier of staticSpecifiers(file)) {
      // `?raw` text and stylesheets import nothing further.
      if (/\?|\.css$/.test(specifier)) continue;
      if (specifier.startsWith(".")) visit(sourceFile(file, specifier));
      else packages.set(specifier, name);
    }
  };
  visit(resolve(src, entry));
  return { files, packages };
}

const LAZY_PACKAGES = /^(recharts|@flanksource\/icons)(\/|$)/;

describe("on-demand dependencies", () => {
  it.each([
    ["index.ts", ["data/TimeseriesPanel.tsx", "data/WorkloadCard.tsx"]],
    ["data.ts", ["data/TimeseriesPanel.tsx", "data/WorkloadCard.tsx"]],
    ["components.ts", ["components/workload-picker-utils.tsx", "components/SecretKeySelector.tsx"]],
    ["connections.ts", ["connections/iconProvider.tsx"]],
  ])("%s does not statically load recharts or the icon pack", (entry, consumers) => {
    const graph = staticGraph(entry);
    // The walk has to reach the consumers, or an empty result would prove nothing.
    expect(consumers.filter((file) => !graph.files.has(file))).toEqual([]);
    expect([...graph.packages].filter(([name]) => LAZY_PACKAGES.test(name))).toEqual([]);
  });
});
