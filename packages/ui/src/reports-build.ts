/**
 * Node-only build helper for single-file reports. Import from `@flanksource/clicky-ui/reports/build`;
 * never from browser code. `esbuild` (and `vite`, only when `styles.entry` is set) are loaded lazily,
 * so the caller's project owns their versions.
 */
/// <reference types="node" />
import { Buffer } from "node:buffer";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export type EsbuildPlugin = { name: string; setup: (build: never) => void | Promise<void> };

export type EsbuildOptions = {
  absWorkingDir?: string;
  stdin?: { contents: string; loader?: string; resolveDir?: string; sourcefile?: string };
  format?: string;
  bundle?: boolean;
  jsx?: string;
  minify?: boolean;
  legalComments?: string;
  define?: Record<string, string>;
  target?: string | string[];
  nodePaths?: string[];
  alias?: Record<string, string>;
  plugins?: EsbuildPlugin[];
  external?: string[];
  outfile?: string;
  [option: string]: unknown;
};

// `never` parameters accept the real esbuild/vite modules, whose option types are narrower than ours.
export type EsbuildApi = { build: (options: never) => Promise<unknown> };

export type ViteApi = { build: (config: never) => Promise<unknown> };

export type ReportBuildMode = "bundled" | "esm";

export type ReportApp = {
  /** Output basename: `<name>-<mode>.js` and `<name>-<mode>.css`. */
  name: string;
  /** Absolute path of a module whose default export is a component taking `{ data }`. */
  entry: string;
  /** Extra stylesheets imported by the app. */
  css?: string[];
  /** Defaults to both. `bundled` inlines React; `esm` leaves `react`/`react-dom` to the import map. */
  modes?: ReportBuildMode[];
};

export type ReportFont = {
  family: string;
  /** Path of the font file. */
  file: string;
  /** Path of a license file, embedded as a comment. */
  licenseFile?: string;
  weight?: string;
  style?: string;
  /** CSS `format()` and MIME subtype; defaults to woff2. */
  format?: string;
};

export type LoadedFont = {
  family: string;
  data: Uint8Array;
  license?: string;
  weight?: string;
  style?: string;
  format?: string;
};

export type ReportStyles = {
  /** Compiled with Vite (add Tailwind etc. through `vite`) and placed first. */
  entry?: string;
  /** Vite inline config merged over `{ root, configFile: false, logLevel: "error", build: { write: false, assetsInlineLimit: MAX_SAFE_INTEGER,rollupOptions: { input: entry } } }`. */
  vite?: Record<string, unknown>;
  /** Literal CSS placed after the compiled entry and before fonts. */
  css?: string;
};

export type ReportBuildContext = { app: ReportApp; mode: ReportBuildMode };

export type ReportBuildOptions = {
  /** Project root; esbuild's `absWorkingDir`. */
  root: string;
  outDir: string;
  /** Name of the `window` global holding the data passed to each app as `data`. */
  global: string;
  /** Id of the element the app mounts into. Defaults to `app`. */
  mountId?: string;
  apps: ReportApp[];
  /** Written to `<outDir>/<file>` (default `imports.json`) as `{ "imports": … }` for the `esm` variants. */
  importMap?: { imports: Record<string, string>; file?: string };
  fonts?: ReportFont[];
  styles?: ReportStyles;
  /** Caller overrides: an options object merged over the defaults, or a function returning the final options. */
  esbuild?: EsbuildOptions | ((base: EsbuildOptions, context: ReportBuildContext) => EsbuildOptions);
  /** Injected for tests or alternate installs; defaults to `import("esbuild")`. */
  esbuildApi?: EsbuildApi;
  viteApi?: ViteApi;
};

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** The generated entry: imports the app and css, reads `window[global]` and mounts with React 18+. */
export function reportEntrySource({
  entry,
  global,
  mountId,
  css = [],
}: {
  entry: string;
  global: string;
  mountId: string;
  css?: string[];
}): string {
  if (!IDENTIFIER.test(global)) throw new Error(`Report global "${global}" is not a valid identifier`);
  return [
    `import { createRoot } from "react-dom/client";`,
    `import App from ${JSON.stringify(entry)};`,
    ...css.map((file) => `import ${JSON.stringify(file)};`),
    `const element = document.getElementById(${JSON.stringify(mountId)});`,
    `if (!element) throw new Error(${JSON.stringify(`Missing #${mountId} mount element`)});`,
    `const data = window[${JSON.stringify(global)}];`,
    `if (data === undefined) throw new Error("Missing window.${global} report data");`,
    `createRoot(element).render(<App data={data} />);`,
    ``,
  ].join("\n");
}

/** Import map entries resolving React from a CDN, with `react` shared (`?external=react`) by react-dom. */
export function esmShImports({
  react,
  reactDom,
  cdn = "https://esm.sh",
}: {
  react: string;
  reactDom: string;
  cdn?: string;
}): Record<string, string> {
  const dom = `${cdn}/react-dom@${reactDom}`;
  return {
    react: `${cdn}/react@${react}`,
    "react/jsx-runtime": `${cdn}/react@${react}/jsx-runtime?external=react`,
    "react-dom": `${dom}?external=react`,
    "react-dom/client": `${dom}/client?external=react`,
    "react-dom/server": `${dom}/server.browser?external=react`,
  };
}

/** Inlined `@font-face` rules (base64 data URLs), each preceded by its license as a preserved CSS comment. */
export function fontFaceCss(fonts: LoadedFont[]): string {
  return fonts
    .map((font) => {
      if (font.data.byteLength === 0) throw new Error(`Font "${font.family}" is empty`);
      const format = font.format ?? "woff2";
      const base64 = Buffer.from(font.data).toString("base64");
      const license = font.license ? `/*! ${font.license} */` : "";
      return (
        license +
        `@font-face{font-family:"${font.family}";font-weight:${font.weight ?? "400"};` +
        `font-style:${font.style ?? "normal"};src:url(data:font/${format};base64,${base64}) format("${format}")}`
      );
    })
    .join("");
}

export async function loadFonts(fonts: ReportFont[]): Promise<LoadedFont[]> {
  return Promise.all(
    fonts.map(async ({ file, licenseFile, ...font }) => ({
      ...font,
      data: await readFile(file),
      ...(licenseFile ? { license: await readFile(licenseFile, "utf8") } : {}),
    })),
  );
}

/** Scalars override; `define`/`alias` merge by key; `plugins`/`external`/`nodePaths` concatenate. */
export function mergeEsbuildOptions(
  base: EsbuildOptions,
  override: EsbuildOptions | ((base: EsbuildOptions) => EsbuildOptions) | undefined,
): EsbuildOptions {
  if (override === undefined) return base;
  if (typeof override === "function") return override(base);
  const merged: EsbuildOptions = { ...base, ...override };
  for (const key of ["define", "alias"] as const) {
    if (base[key] || override[key]) merged[key] = { ...base[key], ...override[key] };
  }
  for (const key of ["plugins", "external", "nodePaths"] as const) {
    if (base[key] || override[key]) merged[key] = [...(base[key] ?? []), ...(override[key] ?? [])] as never;
  }
  return merged;
}

async function loadModule<T>(name: string, root: string): Promise<T> {
  // A variable specifier keeps the optional peer out of type resolution and bundling.
  try {
    const path = createRequire(resolve(root, "package.json")).resolve(name);
    const specifier: string = pathToFileURL(path).href;
    const loaded = (await import(/* @vite-ignore */ specifier)) as T & { default?: T };
    // A CommonJS entry (e.g. Vite's index.cjs) exposes its API only on `default`.
    const api = typeof (loaded as { build?: unknown }).build === "function" ? loaded : loaded.default;
    if (!api) throw new Error(`"${name}" resolved to ${path} but exposes no build API`);
    return api;
  } catch (error) {
    throw new Error(`Report build needs "${name}" installed in ${root}: ${String(error)}`);
  }
}

async function compileStyles(options: ReportBuildOptions, styles: ReportStyles): Promise<string> {
  let css = "";
  if (styles.entry) {
    const vite = options.viteApi ?? (await loadModule<ViteApi>("vite", options.root));
    const input = resolve(options.root, styles.entry);
    const { build: buildOverrides, ...overrides } = styles.vite ?? {};
    // Only the CSS output is kept, so every referenced asset must be inlined as a data URL.
    const result = await vite.build({
      root: options.root,
      configFile: false,
      logLevel: "error",
      ...overrides,
      build: {
        write: false,
        assetsInlineLimit: Number.MAX_SAFE_INTEGER,
        rollupOptions: { input },
        ...(buildOverrides as Record<string, unknown> | undefined),
      },
    } as never);
    const outputs = (Array.isArray(result) ? result : [result]).flatMap(
      (item) => (item as { output: { fileName: string; source?: string | Uint8Array }[] }).output,
    );
    const sheet = outputs.find((asset) => asset.fileName.endsWith(".css"));
    if (!sheet || sheet.source === undefined) throw new Error(`Vite produced no stylesheet for ${styles.entry}`);
    css += typeof sheet.source === "string" ? sheet.source : Buffer.from(sheet.source).toString("utf8");
  }
  return css + (styles.css ?? "");
}

/**
 * Builds every app in every mode into `outDir` as `<name>-<mode>.js` plus a `.css` that starts with the
 * shared styles and inlined fonts. Throws on the first failure.
 */
export async function buildReportBundles(options: ReportBuildOptions): Promise<void> {
  if (options.apps.length === 0) throw new Error("buildReportBundles needs at least one app");
  const esbuild = options.esbuildApi ?? (await loadModule<EsbuildApi>("esbuild", options.root));
  const mountId = options.mountId ?? "app";
  await mkdir(options.outDir, { recursive: true });

  const fonts = fontFaceCss(await loadFonts(options.fonts ?? []));
  const shared = (await compileStyles(options, options.styles ?? {})) + fonts;

  if (options.importMap) {
    const file = resolve(options.outDir, options.importMap.file ?? "imports.json");
    await writeFile(file, JSON.stringify({ imports: options.importMap.imports }));
  }

  for (const app of options.apps) {
    for (const mode of app.modes ?? (["bundled", "esm"] as const)) {
      const outfile = resolve(options.outDir, `${app.name}-${mode}.js`);
      const base: EsbuildOptions = {
        absWorkingDir: options.root,
        stdin: {
          contents: reportEntrySource({
            entry: app.entry,
            global: options.global,
            mountId,
            ...(app.css ? { css: app.css } : {}),
          }),
          loader: "tsx",
          resolveDir: dirname(app.entry),
        },
        format: "esm",
        bundle: true,
        jsx: "automatic",
        minify: true,
        legalComments: "inline",
        define: { "process.env.NODE_ENV": '"production"' },
        target: "es2022",
        nodePaths: [resolve(options.root, "node_modules")],
        external: mode === "bundled" ? [] : ["react", "react-dom"],
        outfile,
      };
      const override = options.esbuild;
      const final = mergeEsbuildOptions(
        base,
        typeof override === "function" ? (current) => override(current, { app, mode }) : override,
      );
      if (final.write === false) throw new Error("Report builds must write their JavaScript; esbuild option write:false is not supported");
      const finalOutfile = typeof final.outfile === "string" ? final.outfile : outfile;
      if (!finalOutfile.endsWith(".js")) throw new Error(`Report outfile "${finalOutfile}" must end in .js`);
      const cssFile = resolve(final.absWorkingDir ?? process.cwd(), finalOutfile).replace(/\.js$/, ".css");
      await mkdir(dirname(cssFile), { recursive: true });
      // esbuild leaves existing output untouched when an app no longer imports CSS.
      await writeFile(cssFile, "");
      await esbuild.build(final as never);
      await writeFile(cssFile, shared + (await readFile(cssFile, "utf8")));
    }
  }
}
