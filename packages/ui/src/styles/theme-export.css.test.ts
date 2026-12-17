import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));

async function loadStylesheet(id: string, base: string) {
  const path = id.startsWith(".")
    ? resolve(base, id)
    : require.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
  return { path, base: dirname(path), content: readFileSync(path, "utf8") };
}

async function buildWithTheme(candidates: string[], hostTheme = "") {
  const compiler = await compile(
    `@import "tailwindcss";\n@import "./theme.css";\n${hostTheme}`,
    { base: here, loadStylesheet },
  );
  return compiler.build(candidates);
}

describe("theme.css", () => {
  it("is exported as uncompiled Tailwind source", () => {
    const manifest = JSON.parse(readFileSync(resolve(here, "../../package.json"), "utf8"));
    expect(manifest.exports["./theme.css"]).toBe("./dist/styles/theme.css");
  });

  it("compiles the DataTable header and density utilities in a host build", async () => {
    const css = await buildWithTheme([
      "bg-table-header",
      "px-table-head-x",
      "py-table-head-y",
      "px-table-cell-x",
      "py-table-cell-y",
    ]);
    expect(css).toMatch(/\.bg-table-header\s*\{\s*background-color: var\(--table-header-bg\)/);
    expect(css).toMatch(/\.px-table-head-x\s*\{\s*padding-inline: var\(--table-head-px\)/);
    expect(css).toMatch(/\.py-table-head-y\s*\{\s*padding-block: var\(--table-head-py\)/);
    expect(css).toMatch(/\.px-table-cell-x\s*\{\s*padding-inline: var\(--table-cell-px\)/);
    expect(css).toMatch(/\.py-table-cell-y\s*\{\s*padding-block: var\(--table-cell-py\)/);
    expect(css).toContain("--clicky-primary-blue:");
  });

  it("carries the runtime-only colours clicky's Go renderers emit", async () => {
    const css = await buildWithTheme([]);
    for (const utility of ["text-fuchsia-950", "bg-amber-50", "text-white"]) expect(css).toContain(`.${utility} {`);
  });

  it("lets a later host @theme override a token", async () => {
    const css = await buildWithTheme(["bg-primary"], "@theme { --color-primary: #047857; }");
    expect(css).toContain("--color-primary: #047857");
    expect(css).toMatch(/\.bg-primary\s*\{\s*background-color: var\(--color-primary\)/);
  });
});
