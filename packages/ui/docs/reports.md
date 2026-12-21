# Interactive reports

`@flanksource/clicky-ui/reports` holds the pieces of a single-file, offline report: a tabbed shell, hash navigation, revision-keyed progress storage and checklist focus. `@flanksource/clicky-ui/reports/build` (Node only) bundles the report into self-contained files. Nothing here knows about a specific product.

## ReportShell

```tsx
import { ReportShell } from "@flanksource/clicky-ui/reports";

<ReportShell
  tabs={[
    { id: "specs", label: "Specifications", content: <Specs /> },
    { id: "tests", label: "Test catalog · 12", content: <Runner /> },
  ]}
  active={active}
  onSelect={setActive}
  actions={<Button onClick={() => window.print()}>Print</Button>}
  className="h-screen"
/>;
```

| Prop | Contract |
| --- | --- |
| `tabs` | `{ id: string; label: ReactNode; content: ReactNode }[]`. At least one; ids unique. |
| `active` | Id of the visible tab. Throws if it matches no tab. |
| `onSelect` | Called with the clicked (or arrow-key-selected) tab id. The shell is controlled. |
| `actions` | Rendered at the end of the tab bar. Hidden when printing. |
| `className` | Added to the root `Workspace`; give it a height (`h-screen`) when the shell owns the page. |

- **Mounted tabs.** Every tab's `content` stays mounted; inactive panels only get `hidden`. Component state, scroll position and unsaved input survive a tab switch. Mount cost is paid up front, so keep expensive tabs lazy inside their own content.
- **Workspace.** The shell is a `Workspace` with one headerless center pane, so it composes with the workspace layout, sizing and theme tokens. The tab strip is `Tabs` (roving tabindex, arrow keys) paired to panels through `aria-controls`/`aria-labelledby`.
- **Responsive.** The tab strip scrolls horizontally when it does not fit and the bar wraps so `actions` drop below it on narrow screens.
- **Print.** The tab bar and `actions` carry `print:hidden`, scroll containers become `overflow-visible`, and only the active panel prints (inactive ones are `hidden`). Style print-only content inside your tabs with Tailwind's `print:` variant. Consumers must let Tailwind scan the shell's classes (`@source` the package's `dist/reports` files, as for other clicky-ui components).

## useReportHash

```ts
const { hash, params, get, has, navigate } = useReportHash();
navigate({ view: "tests", case: id });          // pushes #view=tests&case=…
navigate({ view: "tests" }, { replace: true }); // rewrites the entry
```

The hash is a query string. `useReportHash` re-renders on `hashchange`. `navigate` accepts a record (undefined values are dropped), `URLSearchParams` or a raw string, with or without `#`. `replace: true` uses `history.replaceState` and dispatches `hashchange` itself so subscribers still update. Browsers deliver `hashchange` asynchronously after a plain `navigate`; read the new value on the next render, not on the next line. Pure helpers `parseReportHash(hash)` and `formatReportHash(value)` are exported too.

Typical wiring: `active = params.get("view") ?? "specs"`, `onSelect = (view) => navigate({ view })`.

## useReportProgress

```ts
type Progress = ReportProgressBase & { cases: Record<string, string[]> };

const { progress, error, save, reset, exportJson, download, importJson, importFile } =
  useReportProgress<Progress>({
    storageKey: "my-report.progress.v1",
    revision: data.revision,
    create: (revision) => ({ version: 1, revision, cases: {} }),
    validate: (input) => parseMyProgress(input), // throws on bad content
  });
```

- Stored under `localStorage["<storageKey>:<revision>"]`, so each report build has its own progress. Changing `revision` reloads from that revision's key.
- `ReportProgressBase` is `{ version: number; revision: string }`. Restore and import check both before calling your `validate(input)`; `validate` checks the rest and returns the normalized value, throwing on anything unexpected (unknown ids, duplicates, wrong types).
- A corrupt or foreign stored value does not crash the report: progress falls back to `create(revision)` and `error` says `Could not restore progress. …`. A failed write (quota, private mode) keeps the progress in memory and sets `error` to `Progress is only in memory. Export before closing. …`. A successful `save` clears `error`.
- `save(next | (prev) => next)` persists. `reset()` saves `create(revision)`.
- `exportJson()` returns the JSON string; `download()` saves it as a file (`filename(revision)` or `report-progress-<revision[0..12]>.json`).
- `importJson(raw)` validates and saves, returning `true`. On failure it sets `error` to `Import failed. …`, leaves progress untouched and returns `false`. `importFile(file, { confirm })` reads the file, validates it first, then calls `confirm()` (for example `() => window.confirm("Replace local progress with this file?")`) and only then saves, so users are never asked to confirm a file that cannot be imported.
- `parseReportProgress(raw, { revision, version, validate })` is the same check without React.

## useChecklistFocus

```tsx
const { containerRef, requestFocus } = useChecklistFocus<HTMLDivElement>({ trigger: progress });

function record(id: string) {
  requestFocus();           // before the state change
  save(next);
}

return <div ref={containerRef}>…</div>;
```

After a result is recorded, the next unresolved item should sit at the top of the scroll area with its first pending control focused. `requestFocus()` marks the next `trigger` change as one to act on; the effect then, once:

1. finds the first element matching `nextSelector` inside the container;
2. takes its closest `headerSelector` ancestor and that header's closest `sheetSelector` ancestor (nothing happens if any is missing, or when everything is resolved);
3. sets `offsetProperty` on the sheet to the header's top relative to the sheet, in px;
4. focuses the control with `{ preventScroll: true }`;
5. calls `header.scrollIntoView({ block: "start" })`.

Defaults reproduce the manual-runner markup exactly: `nextSelector = 'header .verdict button[aria-pressed="false"]'`, `headerSelector = "header"`, `sheetSelector = ".report-sheet"`, `offsetProperty = "--step-offset"`. A change of `trigger` without a prior `requestFocus()` (filtering, importing, resetting) moves nothing.

## Single-file build helper

Node only: import from `@flanksource/clicky-ui/reports/build` in a build script, never in browser code. `esbuild` is required in the calling project, and `vite` only when `styles.entry` is used; both are loaded lazily.

```ts
import { buildReportBundles, esmShImports } from "@flanksource/clicky-ui/reports/build";
import tailwind from "@tailwindcss/vite";

await buildReportBundles({
  root,                                    // project root (esbuild absWorkingDir)
  outDir: resolve(root, "dist/report"),
  global: "__REPORT__",                    // window.__REPORT__ is passed to the app as `data`
  mountId: "app",                          // default
  apps: [
    { name: "combined", entry: resolve(root, "src/Combined.tsx"), css: [resolve(root, "src/shared.css")], modes: ["esm"] },
    { name: "runner", entry: resolve(root, "src/Runner.tsx") }, // bundled + esm
  ],
  importMap: { imports: { ...esmShImports({ react: "18.3.1", reactDom: "18.3.1" }) } },
  fonts: [{ family: "Open Sans", file: fontFile, licenseFile, weight: "300 800" }],
  styles: { entry: "src/report.css", vite: { plugins: [tailwind()] } },
  esbuild: (base, { app, mode }) => ({ ...base, alias: { "@": resolve(root, "src") } }),
});
```

| Option | Contract |
| --- | --- |
| `apps[]` | `{ name, entry, css?, modes? }`. The entry's default export is a component taking `{ data }`. Writes `<name>-<mode>.js` and `.css`. `modes` defaults to `["bundled", "esm"]`. |
| `global` | Must be a valid identifier. The generated entry throws at load if the mount element or `window[global]` is missing. |
| `importMap` | Written as `{ "imports": … }` to `<outDir>/imports.json` (override with `file`) for the `esm` variants, which leave `react` and `react-dom` external. `bundled` variants inline React. `esmShImports({ react, reactDom, cdn? })` builds CDN entries. |
| `fonts[]` | `{ family, file, licenseFile?, weight?, style?, format? }` inlined as base64 `@font-face` rules, license kept as a `/*! */` comment. |
| `styles` | `entry` compiled with Vite (`vite` merges over the default inline config, so add Tailwind or other plugins there), then literal `css`, then fonts: all prepended to every app's CSS. |
| `esbuild` | Caller overrides. An object is merged over the defaults (`define` and `alias` merge by key; `plugins`, `external`, `nodePaths` concatenate; other options replace). A function `(base, { app, mode }) => options` returns the final options, for per-app or per-mode changes. |
| `esbuildApi`, `viteApi` | Inject the module instead of importing it. |

Defaults: ESM output, `bundle`, automatic JSX, minified, inline legal comments, `process.env.NODE_ENV` defined as production, target `es2022`, `nodePaths` of `<root>/node_modules`. The pure pieces (`reportEntrySource`, `fontFaceCss`, `loadFonts`, `mergeEsbuildOptions`) are exported for callers that assemble their own build.
