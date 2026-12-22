// @vitest-environment node
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { clickyDev } from "./clicky-dev.ts";

const checkout = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const name = "@flanksource/clicky-ui";

describe("clickyDev", () => {
  let app: string;
  let server: ViteDevServer;

  beforeAll(async () => {
    await mkdir(resolve(checkout, ".tmp"), { recursive: true });
    app = await mkdtemp(resolve(checkout, ".tmp/clicky-dev-"));
    await writeFile(resolve(app, "package.json"), JSON.stringify({ name: "app", dependencies: { react: "*", "react-dom": "*" } }));
    await writeFile(resolve(app, "main.ts"), `import { cn } from "${name}/utils";\nimport { Version } from "${name}/data";\nconsole.log(cn, Version);\n`);
    await writeFile(resolve(app, "app.css"), `@import "${name}/theme.css";\n`);
    server = await createServer({ root: app, configFile: false, logLevel: "silent", server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true }, plugins: [clickyDev({ checkout })] });
  });
  afterAll(async () => {
    await server?.close();
    await rm(app, { recursive: true, force: true });
  });
  const source = async (id: string) => (await server.pluginContainer.resolveId(id, resolve(app, "main.ts")))?.id;

  it("runs every public JavaScript and style entry from source, except those with a separate build", async () => {
    const { exports } = JSON.parse(await readFile(resolve(checkout, "package.json"), "utf8")) as { exports: Record<string, unknown> };
    const built: string[] = [];
    for (const key of Object.keys(exports)) {
      const id = key.includes("*") ? undefined : await source(name + key.slice(1));
      if (id?.startsWith(resolve(checkout, "src"))) expect(existsSync(id), id).toBe(true);
      else built.push(key);
    }
    expect(built).toEqual(["./react-grab", "./react-grab/core", "./react-grab/primitives", "./react-grab/styles.css", "./runtime/*", "./oxlint-plugins", "./json-schema-form.schema.json"]);
  });

  it("matches whole entry names and keeps queries", async () => {
    expect(await source(`${name}/monaco`)).toBe(resolve(checkout, "src/monaco.ts"));
    expect(await source(`${name}/monaco/schema`)).toBe(resolve(checkout, "src/monaco-schema.ts"));
    expect(await source(`${name}/styles.css?inline`)).toBe(`${resolve(checkout, "src/styles/full.css")}?inline`);
  });

  it("serves an app that imports source modules and styles", async () => {
    const main = await server.transformRequest("/main.ts");
    expect(main?.code).toContain("/src/utils.ts");
    expect(main?.code).toContain("/src/data.ts");
    const css = await server.transformRequest("/app.css");
    expect(css?.code).not.toMatch(/@import\s+[\\"']/);
    expect(css?.code).toContain("--background");
  });

  it("shares the app's own peers, serves the checkout and labels the build", () => {
    const { resolve: { dedupe }, optimizeDeps, define, server: { fs } } = server.config;
    expect(dedupe).toEqual(["react", "react-dom"]);
    expect(optimizeDeps.exclude).toContain(name);
    expect(fs.allow).toContain(checkout);
    expect(fs.allow.length).toBeGreaterThan(1);
    expect(JSON.parse(String(define?.__CLICKY_COMMIT__))).toMatch(/^[0-9a-f]{7,}$/);
  });

  it("names the checkout when it is missing", () => {
    expect(() => clickyDev({ checkout: resolve(app, "missing") })).toThrow(/clicky-ui checkout.*missing/);
  });
});
