import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";
import preset from "../tailwind-preset";

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));

async function loadStylesheet(id: string, base: string) {
  const path = id.startsWith(".")
    ? resolve(base, id)
    : require.resolve(id === "tailwindcss" ? "tailwindcss/index.css" : id);
  return { path, base: dirname(path), content: readFileSync(path, "utf8") };
}

async function buildUtilities(candidates: string[]) {
  const compiler = await compile(
    '@import "tailwindcss";\n@import "./clicky-tokens.css";\n@import "./tokens.css";',
    { base: here, loadStylesheet },
  );
  return compiler.build(candidates);
}

/** Declarations of the `[data-density="<name>"]` rule(s) in the token layer. */
function densityBlock(css: string, density: string): string {
  const selector = new RegExp(`\\[data-density="${density}"\\][^{]*\\{([^}]*)\\}`, "g");
  return [...css.matchAll(selector)].map((match) => match[1]).join("\n");
}

describe("surface tokens", () => {
  it.each([
    ["bg-table-header", "--table-header-bg"],
    ["bg-filter-bar", "--filter-bar-bg"],
    ["bg-shell-content", "--shell-content-bg"],
  ])("compiles %s to a real utility reading %s", async (utility, variable) => {
    const baseline = await buildUtilities([]);
    const css = await buildUtilities([utility]);
    expect(css, `${utility} added no CSS of its own`).not.toBe(baseline);
    expect(css).toMatch(new RegExp(`\\.${utility}\\s*\\{\\s*background-color:\\s*var\\(${variable}\\)`));
  });

  it("defaults each surface to the token it used before it was themeable, so nothing shifts", async () => {
    const css = await buildUtilities(["bg-table-header"]);
    expect(css).toMatch(/--table-header-bg:\s*var\(--muted\)/);
    expect(css).toMatch(/--filter-bar-bg:\s*var\(--background\)/);
    expect(css).toMatch(/--shell-content-bg:\s*var\(--background\)/);
  });

  it("mirrors the surfaces into the v3 preset", () => {
    const colors = preset.theme?.extend?.colors as Record<string, unknown>;
    expect({
      tableHeader: colors["table-header"],
      filterBar: colors["filter-bar"],
      shellContent: colors["shell-content"],
    }).toEqual({
      tableHeader: "var(--table-header-bg)",
      filterBar: "var(--filter-bar-bg)",
      shellContent: "var(--shell-content-bg)",
    });
  });
});

describe("density-driven table padding", () => {
  it.each([
    ["px-table-cell-x", "padding-inline", "--table-cell-px"],
    ["py-table-cell-y", "padding-block", "--table-cell-py"],
    ["px-table-head-x", "padding-inline", "--table-head-px"],
    ["py-table-head-y", "padding-block", "--table-head-py"],
  ])("compiles %s to %s from %s", async (utility, property, variable) => {
    const css = await buildUtilities([utility]);
    expect(css).toMatch(new RegExp(`\\.${utility}\\s*\\{\\s*${property}:\\s*var\\(${variable}`));
  });

  it("gives every density its own cell and header padding, matching the classes DataTable used", async () => {
    const css = await buildUtilities(["px-table-cell-x"]);
    const pick = (density: string) =>
      Object.fromEntries(
        [...densityBlock(css, density).matchAll(/(--table-(?:cell|head)-p[xy]):\s*([^;]+);/g)].map((m) => [m[1], m[2]!.trim()]),
      );
    expect({
      compact: pick("compact"),
      comfortable: pick("comfortable"),
      spacious: pick("spacious"),
    }).toEqual({
      compact: { "--table-cell-px": "0.5rem", "--table-cell-py": "0.125rem", "--table-head-px": "0.5rem", "--table-head-py": "0.25rem" },
      comfortable: { "--table-cell-px": "0.625rem", "--table-cell-py": "0.375rem", "--table-head-px": "0.625rem", "--table-head-py": "0.375rem" },
      spacious: { "--table-cell-px": "1rem", "--table-cell-py": "0.75rem", "--table-head-px": "1rem", "--table-head-py": "0.75rem" },
    });
  });

  it("mirrors the padding scale into the v3 preset spacing", () => {
    const spacing = preset.theme?.extend?.spacing as Record<string, string>;
    expect({
      cellX: spacing["table-cell-x"],
      cellY: spacing["table-cell-y"],
      headX: spacing["table-head-x"],
      headY: spacing["table-head-y"],
    }).toEqual({
      cellX: "var(--table-cell-px)",
      cellY: "var(--table-cell-py)",
      headX: "var(--table-head-px)",
      headY: "var(--table-head-py)",
    });
  });
});
