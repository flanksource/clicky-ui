import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// An app that takes the form, tabs and split panes from /components and the
// schema viewer from /data must not have Monaco in its module graph: not even
// behind `import()`, because a bundler still emits the chunk, and Monaco's
// workers (`new Worker(new URL(...))`) keep a single-file IIFE build from
// existing at all. The Monaco-backed pieces are opt-in through their own entries.

const SRC = dirname(fileURLToPath(import.meta.url));

const MONACO_PACKAGES = /^(monaco-editor|@monaco-editor\/)/;
const MONACO_MODULES = /(^|\/)(monaco|EmbeddedPlayground)(\.|\/)/;
const CODE_EXTENSIONS = [".ts", ".tsx"];
// Stylesheets, data and Vite `?raw` / `?url` imports are not source modules.
const ASSET_SPECIFIER = /(\.(css|json|svg|png)|\?[a-z]+)$/;

function resolveRelative(from: string, specifier: string): string | null {
  if (ASSET_SPECIFIER.test(specifier)) return null;
  const base = resolve(dirname(from), specifier);
  const stem = base.replace(/\.(js|jsx)$/, "");
  const candidates = [
    base,
    ...CODE_EXTENSIONS.map((ext) => stem + ext),
    ...CODE_EXTENSIONS.map((ext) => resolve(base, `index${ext}`)),
  ];
  const found = candidates.find(
    (candidate) => /\.(ts|tsx)$/.test(candidate) && existsSync(candidate) && statSync(candidate).isFile(),
  );
  if (!found) throw new Error(`${relative(SRC, from)} imports ${specifier}, which resolves to no source module`);
  return found;
}

/**
 * Every module specifier a file pulls into a build: static imports, re-exports
 * and `import()`. `import type` / `export type` are erased before bundling, so
 * they add nothing to the graph.
 */
function runtimeSpecifiers(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const specifiers: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && !node.importClause?.isTypeOnly && ts.isStringLiteral(node.moduleSpecifier)) {
      specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isExportDeclaration(node) &&
      !node.isTypeOnly &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      specifiers.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return specifiers;
}

interface Reached {
  modules: Set<string>;
  packages: Set<string>;
  /** Where each module was first reached from, for naming the chain. */
  parent: Map<string, string>;
}

function walk(entry: string): Reached {
  const reached: Reached = { modules: new Set(), packages: new Set(), parent: new Map() };
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.pop()!;
    if (reached.modules.has(file)) continue;
    reached.modules.add(file);
    for (const specifier of runtimeSpecifiers(file)) {
      if (!specifier.startsWith(".")) {
        reached.packages.add(specifier);
        continue;
      }
      const target = resolveRelative(file, specifier);
      if (target === null) continue;
      if (!reached.parent.has(target)) reached.parent.set(target, file);
      queue.push(target);
    }
  }
  return reached;
}

function chain(reached: Reached, entry: string, file: string): string {
  const path = [file];
  while (path[0] !== entry) path.unshift(reached.parent.get(path[0]!)!);
  return path.map((p) => relative(SRC, p)).join(" -> ");
}

describe("the graph walker", () => {
  it("follows import() and ignores type-only imports, so a lazy Monaco chunk cannot hide", () => {
    expect(runtimeSpecifiers(resolve(SRC, "expressions/playground/LazyEmbeddedPlayground.tsx"))).toEqual([
      "react",
      "../../data/Icon",
      "../../icons",
      "./EmbeddedPlayground.tsx",
    ]);
  });

  it("walks from an entry through re-exports into the components it exports", () => {
    const reached = walk(resolve(SRC, "components.ts"));

    expect(reached.modules).toContain(resolve(SRC, "components/JSONPathField.tsx"));
  });
});

describe.each(["components.ts", "data.ts"])("the %s entry", (entryName) => {
  const entry = resolve(SRC, entryName);
  const reached = walk(entry);

  it("reaches no monaco package", () => {
    expect([...reached.packages].filter((name) => MONACO_PACKAGES.test(name)).join("\n")).toBe("");
  });

  it("reaches no monaco-backed module, statically or through import()", () => {
    const offenders = [...reached.modules]
      .filter((file) => MONACO_MODULES.test(relative(SRC, file)))
      .map((file) => chain(reached, entry, file));
    expect(offenders.join("\n")).toBe("");
  });
});
