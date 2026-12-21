// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  buildReportBundles,
  esmShImports,
  fontFaceCss,
  mergeEsbuildOptions,
  reportEntrySource,
  type EsbuildApi,
  type EsbuildOptions,
} from "../reports-build";

describe("reportEntrySource", () => {
  const source = reportEntrySource({ entry: "/src/App.tsx", global: "__REPORT__", mountId: "app", css: ["/src/a.css"] });

  it("imports the app and css, reads the global and mounts into the element", () => {
    expect(source).toContain('import App from "/src/App.tsx"');
    expect(source).toContain('import "/src/a.css"');
    expect(source).toContain('window["__REPORT__"]');
    expect(source).toContain('document.getElementById("app")');
    expect(source).toContain("<App data={data} />");
  });

  it("fails loudly at runtime when the mount point or data is missing", () => {
    expect(source).toMatch(/throw new Error\("Missing #app/);
    expect(source).toMatch(/throw new Error\("Missing window\.__REPORT__/);
  });

  it("rejects a global that is not an identifier", () => {
    expect(() => reportEntrySource({ entry: "/a.tsx", global: "a.b", mountId: "app" })).toThrow(/identifier/);
  });
});

describe("esmShImports", () => {
  it("pins react and react-dom against the CDN with react external", () => {
    expect(esmShImports({ react: "18.3.1", reactDom: "18.3.1" })).toEqual({
      react: "https://esm.sh/react@18.3.1",
      "react/jsx-runtime": "https://esm.sh/react@18.3.1/jsx-runtime?external=react",
      "react-dom": "https://esm.sh/react-dom@18.3.1?external=react",
      "react-dom/client": "https://esm.sh/react-dom@18.3.1/client?external=react",
      "react-dom/server": "https://esm.sh/react-dom@18.3.1/server.browser?external=react",
    });
  });

  it("supports a custom CDN", () => {
    expect(esmShImports({ react: "1", reactDom: "1", cdn: "https://cdn.test" }).react).toBe(
      "https://cdn.test/react@1",
    );
  });
});

describe("fontFaceCss", () => {
  it("inlines fonts as base64 @font-face rules with their license", () => {
    const css = fontFaceCss([
      { family: "Test Sans", weight: "300 800", data: new Uint8Array([1, 2, 3]), license: "MIT License" },
    ]);
    expect(css).toContain("/*! MIT License */");
    expect(css).toContain('font-family:"Test Sans"');
    expect(css).toContain("font-weight:300 800");
    expect(css).toContain("src:url(data:font/woff2;base64,AQID)");
    expect(css).toContain('format("woff2")');
  });

  it("defaults weight and style and omits a missing license", () => {
    const css = fontFaceCss([{ family: "F", data: new Uint8Array([0]) }]);
    expect(css).toContain("font-weight:400");
    expect(css).toContain("font-style:normal");
    expect(css).not.toContain("/*!");
  });

  it("rejects empty font data", () => {
    expect(() => fontFaceCss([{ family: "F", data: new Uint8Array() }])).toThrow(/empty/);
  });
});

describe("mergeEsbuildOptions", () => {
  const base: EsbuildOptions = {
    minify: true,
    define: { a: "1" },
    alias: { x: "/x" },
    external: ["react"],
    plugins: [{ name: "base", setup() {} }],
  };

  it("overrides scalars and merges maps and lists", () => {
    const merged = mergeEsbuildOptions(base, {
      minify: false,
      define: { b: "2" },
      alias: { y: "/y" },
      external: ["react-dom"],
      plugins: [{ name: "extra", setup() {} }],
      target: "es2020",
    });
    expect(merged.minify).toBe(false);
    expect(merged.define).toEqual({ a: "1", b: "2" });
    expect(merged.alias).toEqual({ x: "/x", y: "/y" });
    expect(merged.external).toEqual(["react", "react-dom"]);
    expect(merged.plugins?.map((p) => p.name)).toEqual(["base", "extra"]);
    expect(merged.target).toBe("es2020");
  });

  it("lets a caller function replace the options wholesale", () => {
    const merged = mergeEsbuildOptions(base, (current) => ({ ...current, minify: false, external: [] }));
    expect(merged.external).toEqual([]);
    expect(merged.define).toEqual({ a: "1" });
  });
});

describe("buildReportBundles", () => {
  const scratch = resolve(process.cwd(), ".tmp");
  let root = "";
  beforeAll(async () => {
    await mkdir(scratch, { recursive: true });
    root = await mkdtemp(join(scratch, "report-build-"));
    await mkdir(join(root, "fonts"), { recursive: true });
    await writeFile(join(root, "fonts", "f.woff2"), new Uint8Array([1, 2, 3]));
    await writeFile(join(root, "fonts", "LICENSE"), "Font License");
    await writeFile(join(root, "app.css"), ".app{}");
  });
  afterAll(() => rm(root, { recursive: true, force: true }));

  function fakeEsbuild() {
    const calls: EsbuildOptions[] = [];
    const api: EsbuildApi = {
      build: vi.fn(async (options: EsbuildOptions) => {
        calls.push(options);
        await writeFile(String(options.outfile).replace(/\.js$/, ".css"), "/*app*/");
      }),
    };
    return { api, calls };
  }

  it("builds bundled and esm variants per app, prepends fonts and css, and writes the import map", async () => {
    const { api, calls } = fakeEsbuild();
    const outDir = join(root, "out");
    await mkdir(outDir, { recursive: true });
    await buildReportBundles({
      root,
      outDir,
      global: "__R__",
      apps: [
        { name: "report", entry: join(root, "App.tsx"), css: [join(root, "app.css")] },
        { name: "single", entry: join(root, "Single.tsx"), modes: ["esm"] },
      ],
      importMap: { imports: { react: "https://esm.sh/react@18" } },
      fonts: [{ family: "F", file: join(root, "fonts", "f.woff2"), licenseFile: join(root, "fonts", "LICENSE") }],
      styles: { css: "/*extra*/" },
      esbuild: { target: "es2020" },
      esbuildApi: api,
    });

    expect(calls.map((c) => String(c.outfile).slice(outDir.length + 1))).toEqual([
      "report-bundled.js",
      "report-esm.js",
      "single-esm.js",
    ]);
    const [bundled, esm] = calls;
    expect(bundled?.external).toEqual([]);
    expect(esm?.external).toEqual(["react", "react-dom"]);
    expect(bundled?.target).toBe("es2020");
    expect(bundled?.bundle).toBe(true);
    expect(bundled?.stdin?.contents).toContain('window["__R__"]');

    const css = await readFile(join(outDir, "report-esm.css"), "utf8");
    expect(css.startsWith("/*extra*/")).toBe(true);
    expect(css).toContain("/*! Font License */");
    expect(css).toContain("base64,AQID");
    expect(css.endsWith("/*app*/")).toBe(true);

    expect(JSON.parse(await readFile(join(outDir, "imports.json"), "utf8"))).toEqual({
      imports: { react: "https://esm.sh/react@18" },
    });
  });

  it("discards a previous stylesheet when the app no longer imports CSS", async () => {
    const sheet = join(root, "plain-esm.css");
    await writeFile(sheet, ".obsolete{}");
    await buildReportBundles({
      root,
      outDir: root,
      global: "__R__",
      apps: [{ name: "plain", entry: join(root, "Plain.tsx"), modes: ["esm"] }],
      styles: { css: ".shared{}" },
      esbuildApi: { build: async () => undefined },
    });
    expect(await readFile(sheet, "utf8")).toBe(".shared{}");
  });

  it("fails when there are no apps", async () => {
    await expect(
      buildReportBundles({ root, outDir: root, global: "__R__", apps: [], esbuildApi: fakeEsbuild().api }),
    ).rejects.toThrow(/at least one app/);
  });
});
