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

describe("negative token", () => {
  it("compiles text-negative to a real utility", async () => {
    const baseline = await buildUtilities([]);
    const css = await buildUtilities(["text-negative"]);
    expect(css, "text-negative added no CSS of its own").not.toBe(baseline);
    expect(css).toMatch(/\.text-negative\s*\{\s*color:\s*var\(--negative\)/);
  });

  it("is its own token rather than an alias of destructive", async () => {
    const css = await buildUtilities(["text-negative"]);
    expect(css).toMatch(/--negative:\s*var\(--clicky-error-700\)/);
    expect(css).toMatch(/--destructive:\s*var\(--clicky-error\)/);
  });

  it("mirrors the token into the v3 preset for tailwind-3 consumers", () => {
    const colors = preset.theme?.extend?.colors as Record<string, unknown>;
    expect(colors.negative).toBe("var(--negative)");
  });
});
