# @flanksource/clicky-ui

`CommentCapture` from `@flanksource/clicky-ui/comments` shows a captured element's page URL, component, source, HTML and optional screenshot. Pass these fields through `capture`; omit it to show the empty state. Its sidebar summary stays on one line and expands on click. Pass `expanded` for a dedicated Capture tab, and use `renderRootDetails` on `CommentThreadList` or `CommentSidePanel` to retain context in both the sidebar and maximized thread.

To name delivery badges, wrap comments in `AgentIdentityProvider` from `@flanksource/clicky-ui/chat` and set `identities[sessionId].sessionName` to the session title. The badge shows `@session-name` with the delivery receipt; an unavailable name is shown as `@session-id`.

## React Grab element picker

The react-grab fork in `react-grab/` ships as `@flanksource/clicky-ui/react-grab`. Like upstream, it renders with Solid, which is bundled into the picker, and embeds Tailwind v4 CSS in a shadow root. It needs no React of its own and never registers a renderer with the page's React DevTools hook, so it inspects and freezes only the page's React. Import the main entry to initialize automatically, or initialize explicitly through the core entry:

```tsx
import { init } from "@flanksource/clicky-ui/react-grab/core";

const picker = init();
// Dispose when the owning page or extension unloads.
picker.dispose();
```

Pages can attach literal context with any `data-grab-*` attribute. Attributes on `html` and `body` supply page context; attributes on the selected element and its ancestors supply element context, ordered from outermost to innermost. Sibling attributes are excluded. Attribute values retain multiline text and are never executed or parsed as JSON.

```html
<html data-grab-project="acme" data-grab-context="Order management">
  <body data-grab-route="/orders">
    <section data-grab-context="Pending orders">
      <button data-grab-order-id="order-7" data-grab-context="Approve this order">Approve</button>
    </section>
  </body>
</html>
```

Context is included in copied element information, element references and `getStackContext()` results, including extension TODO captures. `getGrabContext(element)` returns structured page and element entries; `formatGrabContext(context)` formats them as text. Both are exported from the main and core entries. Open shadow-root ancestors are included; iframe context comes from the selected element's document.

Build with `pnpm --filter @flanksource/clicky-ui build:react-grab`. Run `check:react-grab`, `test:react-grab` and `check:react-grab-fork` through the same filter. The normal Clicky UI build includes these picker artifacts and upstream license notices.

Flanksource's React component library built on [shadcn/ui](https://ui.shadcn.com/) with light/dark theming and density presets.

## Install

```bash
pnpm add @flanksource/clicky-ui @tanstack/react-query react react-dom tailwindcss
npm install @flanksource/clicky-ui @tanstack/react-query react react-dom tailwindcss
yarn add @flanksource/clicky-ui @tanstack/react-query react react-dom tailwindcss
bun add @flanksource/clicky-ui @tanstack/react-query react react-dom tailwindcss
```

## Usage

```tsx
import { Button } from "@flanksource/clicky-ui/components";
import { ThemeProvider, DensityProvider } from "@flanksource/clicky-ui/hooks";
import "@flanksource/clicky-ui/styles.css";

export function App() {
  return (
    <ThemeProvider>
      <DensityProvider>
        <Button variant="default">Click me</Button>
      </DensityProvider>
    </ThemeProvider>
  );
}
```

## Tailwind picker fields

`TailwindColorPickerField` and `TailwindNumberPickerField` combine a raw value and a searchable Tailwind lookup in one input. Import them and `TailwindPickerValue` from `@flanksource/clicky-ui/components`. Values explicitly distinguish `{ kind: "literal", value: "#326ce5" }` or `{ kind: "literal", value: 14 }` from `{ kind: "utility", value: "text-sm" }`. `onChange` receives typing immediately, keeping unfinished numeric text such as `"33."` intact; it is the host's responsibility to validate drafts and apply literal values or classes.

```tsx
import { useState } from "react";
import { TailwindNumberPickerField, type TailwindPickerValue } from "@flanksource/clicky-ui/components";

export function FontSizeField() {
  const [value, setValue] = useState<TailwindPickerValue>({ kind: "literal", value: 14 });
  return <TailwindNumberPickerField ariaLabel="Font size" property="fontSize" value={value} onChange={setValue} />;
}
```

Color `utility` selects the class prefix (`bg`, `text`, `fill`, `stroke`, or `border`; defaults to `bg`). Choices include theme tokens and the Tailwind palette, with a native color swatch for literal entry. `resolveColor` can resolve CSS variables in a selected element's theme. Number `property` selects the `fontSize`, `strokeWidth`, or `opacity` scale. Both accept `ariaLabel` for the accessible name, `id` for an external label, `size` for control density, and `disabled` to prevent editing. Optional `onReset` adds an in-field reset button; `resetLabel` overrides its accessible label. Class choices remain separate from presentation attributes so hosts can preserve unrelated classes and responsive variants. Run `pnpm dev:storybook` from the repository root to inspect **Forms / Tailwind pickers**.

## Runtime settings

Compose `SpecRuntimeBar` with the detailed `SpecRuntimeEditor` from `@flanksource/clicky-ui/ai`. The bar owns mode, model, effort, permission posture, cost, timeout, source/worktree, and commit timing. The detailed editor provides prompt, fallback, tool-policy, environment, checkout, and workflow details. Token and turn limit inputs are omitted; existing values survive edits and serialization.

Session ID is editable only with `variant="preset"`. Environment variables always use `SecretKeySelector` for source, resource name, and key. Supply `secretSelector` catalog loaders to offer resource and key suggestions; without a catalog, users enter reference names and keys directly. Literal values remain a separate source. Shared comboboxes and dropdown menus expand to the available viewport height and scroll when their options exceed it.

```tsx
import { useState } from "react";
import {
  SpecRuntimeBar,
  SpecRuntimeEditor,
  type AISpecRuntimeValue,
} from "@flanksource/clicky-ui/ai";

export function RuntimeSettings() {
  const [value, setValue] = useState<AISpecRuntimeValue>({ mode: "agent" });
  return (
    <SpecRuntimeEditor
      value={value}
      onChange={setValue}
      beforeSections={<SpecRuntimeBar value={value} onChange={setValue} />}
    />
  );
}
```

Pass the host's `models` and `families` catalogs to both components. `effectiveMode` and `effectiveModel` describe inherited identity without copying it into the draft. Set `readOnly` on both components for protected layers. `inheritedCommits` supplies the lower layer's commit policy; an explicit empty commit list selects Never. `variant="preset"` omits task-owned worktree paths, and `sections` restricts bar actions for hosts such as verification-only editors. Use `PromptRunEditor` for a run composer with single/multi-model runtime bars and shared limits.

## Verification details

`VerificationResults` renders typed fixture steps through `verificationAdapters()`. **Detail** explains execution: commands, assertions, a compact wait summary, events and exported variables. **Outputs** contains the selected attempt's final structured result, including `null` and empty objects. The header's attempt selector appears for multiple attempts and defaults to the latest; selecting an attempt switches its execution, wait, Outputs and Copy details together, while the tree and run totals retain the step's overall verdict. Reports without stored historical evidence say so when that attempt is selected.

Waits retain the effective policy, outcome, actual elapsed `durationMs`, final `outputs`, and optional terminal `error` and `trace`. Intermediate poll values are not persisted. The summary shows the condition, elapsed badge, outcome and truncated output preview on one line; the full condition is available on hover, full outputs in the Outputs tab, and schedule/error diagnostics in the Wait details disclosure. `TestRunner` and `VerificationResults` accept `activeAttempt` and `onAttemptChange` for hosts that store the selection in the URL. Domain adapters supply `{ id, status, durationMs, node }` views through `detailAttempts`.

Hosts can replace just the wait section without replacing the rest of the fixture renderer:

```tsx
import {
  VerificationResults,
  verificationAdapters,
  type VerifyReport,
} from "@flanksource/clicky-ui/data";

const adapters = verificationAdapters({
  renderWait: (wait) => (
    <p>
      {wait.outcome}: {wait.durationMs}ms
    </p>
  ),
});

export function VerificationPanel({ report }: { report: VerifyReport }) {
  return <VerificationResults report={report} adapters={adapters} />;
}
```

The optional `renderWait` callback receives the parsed final `WaitDetail`. Omitting it uses the compact row; returning `null` deliberately hides the wait section. `StepWait` exposes the standard rendering for custom compositions, and `StepOutputs` renders final outputs independently of the execution sections.

## Typed properties

`Properties` displays metadata as a two-column list. Each item has a stable `key`, a raw `value`, and an optional `type` and `unit`. Objects and arrays use the expandable JSON viewer; strings remain literal unless `type: "json"` is specified. Numeric types require finite numbers, and formatted values retain the original value in a tooltip.

```tsx
import { Properties } from "@flanksource/clicky-ui/data";

export function RuntimeProperties() {
  return (
    <Properties
      keyRef="runtime"
      items={[
        { key: "memory", value: 1048576, type: "bytes" },
        { key: "uptime", value: 90000, type: "duration", unit: "ms" },
        { key: "load", value: 0.25, type: "number", unit: "percentunit" },
        { key: "enabled", value: false, type: "boolean" },
        { key: "started", value: 1704067200000, type: "date" },
        { key: "config", value: '{"enabled":true}', type: "json" },
      ]}
    />
  );
}
```

`type` accepts `text`, `json`, `bytes`, `duration`, `number`, `boolean`, or `date`. Bytes use binary scaling. Durations default to milliseconds; set `unit: "s"` for seconds. Numeric units also accept the shared unit registry, including `percent`, `percentunit`, and `Bps`. Dates accept a `Date`, an ISO string, or a timestamp in milliseconds. `keyRef` persists the density selected in the display menu. Custom `renderValue` renderers override typed formatting, and `prefixActions` or `suffixActions` add per-row actions without changing the raw value.

## Clicky AST Renderer

```tsx
import { Clicky, type ClickyDocument } from "@flanksource/clicky-ui/clicky";

const document: ClickyDocument = {
  version: 1,
  node: {
    kind: "text",
    text: "hello from clicky",
    plain: "hello from clicky",
  },
};

export function ClickyPanel() {
  return <Clicky data={document} />;
}
```

`Clicky` also accepts a JSON string payload. The intended producer is the sibling `clicky` repo's tagged `html-react` AST, which preserves structural types such as trees, tables, code blocks, collapsed sections, buttons, and nested text content.

## Operation explorer

`OperationCatalog` and `EntityExplorerApp` (both exported from `@flanksource/clicky-ui/rpc`) render an OpenAPI spec — fetched via an `OperationsApiClient` — as a navigable list of operations grouped by entity surface. They expect the spec to declare `x-clicky` surface metadata for the surfaces they should expose. See `apps/kitchen-sink/src/demos/OperationExplorerDemo.tsx` for a fake-client example.

### Recorded SQL Server traces

Import `SqlServerTraceView`, `OperationCatalog` and `sqlTraceTable` from `@flanksource/clicky-ui/rpc`. Give the viewer a bounded height so the table can virtualize rows. The host supplies the session controls and a catalog connected to the SQL XEvents profile.

```tsx
<SqlServerTraceView {...header} session={session}>
  <OperationCatalog
    {...catalog}
    {...sqlTraceTable}
    lockedValues={{ stream: events.stream, afterSeq: "", toSeq: "", offset: "" }}
    recordedStream={{ generation: events.generation, through: events.to }}
    follow={session.localWriter && !isSessionTerminal(session.state)}
    rowDetail={{ style: "dialog", render: renderEvent, footer: renderActions }}
  />
</SqlServerTraceView>
```

Render the catalog once `session.events` is available and readable. Pass its generation to isolate cached cursor pages and its last committed sequence as `through`. The catalog reads history through this boundary and follows later events. Scrolling into history or pausing holds incoming rows until the reader requests them. Use `SqlTraceEventDetail` for the full UTC timestamp and `SqlTraceActions` for host-specific editor and estimated plan callbacks.

## Timeseries widgets and WorkloadCard

`TimeseriesPanel`, `TimeseriesGauge`, `TimeseriesCoreBars` and `WorkloadCard` (from `@flanksource/clicky-ui/data`) poll their series with `@tanstack/react-query`, so they **must render under the host application's `QueryClientProvider`**. React Query v5 is a required peer dependency, ensuring clicky-ui and its host use the same Query Client context rather than installing isolated copies.

Each series is either URL-backed (`baseUrl + id`, loaded through `fetcher(url)`) or function-backed via `load`:

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { WorkloadCard } from "@flanksource/clicky-ui/data";

const queryClient = new QueryClient();

<QueryClientProvider client={queryClient}>
  <WorkloadCard
    workload={{
      type: "EC2 instance",
      name: "build-runner-1",
      status: { label: "running", health: "healthy" },
      metadata: [{ label: "region", value: "us-east-1" }],
    }}
    metrics={{
      cpu: {
        value: {
          id: "i-0a1b2c3d.cpu", // cache identity: unique per data source
          load: ({ range, signal }) =>
            api.instanceCpu("i-0a1b2c3d", { range, signal }),
        },
        max: 4000,
      },
    }}
  />
</QueryClientProvider>;
```

A `load`-backed series is cached under `["timeseries", "load", id, range]`: **the `id` is the cache identity**, so two series that share an id share one cached response. The loader receives the widget's `range` and react-query's `AbortSignal`, which aborts when the query is cancelled (for example on unmount). URL-backed series keep their `["timeseries", requestUrl]` key. See the [timeseries guide](../../apps/docs/src/content/docs/guides/timeseries.md) for details.

### Change listeners (`x-on-change`)

A property's `x-on-change` entries act on its sibling fields while `when` holds (and `else` while it does not). `hide`/`show`, `enable`/`disable`, `require`/`optional` and `patch` are derived state, recomputed from the current value on every render. `set` and `reset` fire only when the field is edited. `patch` merges standard keywords over a sibling, so a listener can make it `readOnly` or `writeOnly`, or change its `title`, `enum` or bounds:

```json
"Status": {
  "type": "string",
  "enum": ["draft", "signed"],
  "x-on-change": [{
    "when": { "const": "signed" },
    "patch": {
      "Amount": { "readOnly": true },
      "Rate": { "title": "Agreed rate", "minimum": 0, "maximum": 25 }
    }
  }]
}
```

A patch may not change a field's shape (`type`, `properties`, `items`, `allOf`, …), its `required`-ness or its value (`default`, `const`); the form throws, pointing at the action that does. The Form listeners kitchen-sink demo has runnable examples of every action.

A `hide`/`show`/`enable`/`disable` target or a `patch` key may be a `/`-separated path into a sibling's subtree: `groups/Rates` hides a group, and `groups/Rates/Fee` hides one column of it, because an array is crossed into its `items`. An object's `x-on-load` entries have the same shape. Their `when` reads the object itself, they apply before any `x-on-change`, and they allow only the derived actions and `patch`. See the JSON Schema extensions reference in the docs app for the full grammar and ordering.

A `writeOnly: true` field is an input that is never read back: an editable form renders it normally, while a view renders nothing for it. A view is a `readOnly` form, anything under a `readOnly` object, array or map, or a field that is itself `readOnly`. `x-disabled` is not a view, so a disabled subtree keeps its controls. Use `format: "password"` to mask the value while it is edited.

## Markdown editor field

`JsonSchemaForm` fields with `format: md` — and the standalone `MdxEditorField` exported from `@flanksource/clicky-ui/mdx-editor` — render an [MDXEditor](https://mdxeditor.dev/)-backed rich-text field. Its base styles ship as a **separate** stylesheet so apps that don't use the field don't pay its weight (the editor's JavaScript is also loaded lazily, on first render). Import it once at the app root, in addition to `styles.css`:

```tsx
import "@flanksource/clicky-ui/styles.css";
import "@flanksource/clicky-ui/mdx-editor.css"; // only if you render the markdown field
```

Without this import the field renders, but its toolbar and content are unstyled.

If Markdown cannot be imported, the field displays the parsing error and preserves the document in a source editor. Correct the source and choose **Retry rich text** to reopen the rich-text editor. Source edits use the same `onChange` callback; read-only and disabled fields remain protected. Loading another document through `value` retries its import automatically.

`MdxEditorField` also exposes an imperative handle (`getMarkdown`, `setMarkdown`, `focus`, `insertMarkdown`), `fullHeight`, `wrapEditor`, line-aware parse errors and an `onError` callback for parse and load failures. See [editors, comments and forms](./docs/editors-comments-and-forms.md).

## Shell, URL state, editors and forms

Props-only primitives that work on React 18 and 19. Navigation and URL state go through the `RouterAdapter`, which now carries optional `search` and `hash`; see [shell navigation and URL state](./docs/shell-navigation-and-url-state.md).

- **AppShell**: `match` on a nav item derives the active highlight from the pathname, `order` applies to list and tree variants, `sidebarFooter` accepts `(collapsed) => ReactNode` (a plain node is hidden while collapsed), `contentErrorBoundary` keeps the rail usable when a page crashes.
- **`Tabs` / `TabPanel`**: WAI-ARIA tablist with roving tabindex, arrow/Home/End keys, truly disabled tabs, horizontal scroll, `idPrefix` pairing and `urlParam` to keep the selection in the query string.
- **`ErrorWrapper`**: `resetKeys` retries after a crash when a key changes; `variant="inline"` fills its region.
- **`useUrlState`, `useUrlTableState`**: typed query-string state and DataTable search/sort/page/filter state.
- **`useUnsavedChangesGuard`**: `beforeunload` while dirty plus `confirmNavigation()` for in-app navigation.
- **Tokens**: `bg-table-header`, `bg-filter-bar`, `bg-shell-content`, `px/py-table-cell-*`, `px/py-table-head-*`; `text-negative` for negative amounts.
- **`DataTable`**: follows `ThemeProvider` when `theme` is omitted, `kind: "amount"` columns (and `Money`), `summaryRow`, `selectionBar={false}` with a host-mounted `SelectionActionBar`, and bulk-action confirms that collect a `reason`. `LazyGroupTree` renders server-grouped, lazily paged rows and `DataTableGroupByPicker` edits a multi-level group-by.
- **Forms**: `FileDropzone` (validated, per-file progress, cancel, retry), `KeyValueField` (record or entries, duplicate-key validation), `KeyValueList` (`layout="grid"`, `hideEmpty`), `FieldDiff` (before/after table), `ConfirmDialog` / `useConfirm().confirmWithReason` (`reason` field), and `JsonSchemaForm` extension `formats` matched by `x-clicky-component`.
- **Comments**: `CommentProvider` takes `loading`, `error` and `onRetry`.
- **Monaco and the expression playground**: `MonacoEditor` takes `theme`, `options`, `minLines`/`maxLines`, `overflowWidgets="floating"` and `completions`; `ExpressionPlayground` accepts host `languages`, `renderResult` and `tabs`, and `useEvaluation` is the generic evaluation hook. See [the expressions guide](./docs/expressions.md).
- **`ThemeProvider`** applies `defaultTheme` (and honours `storageKey`) until a theme is stored.

## Bundle size guidance

Prefer subpath imports in production apps:

```tsx
import { Button } from "@flanksource/clicky-ui/components";
import { cn } from "@flanksource/clicky-ui/utils";
import { DataTable } from "@flanksource/clicky-ui/data";
```

The root `@flanksource/clicky-ui` barrel remains supported for compatibility and convenience, but subpaths give bundlers a smaller entry surface. Import `@flanksource/clicky-ui/styles.css` once at the app root. Markdown parsing and code highlighting are loaded asynchronously by their components.

The published package uses plain semver dependency ranges and does not require pnpm workspace or catalog protocols. The package ships ESM and CommonJS entrypoints for the public subpaths above.

## Expression language support

Import gomplate-compatible Monaco language support from `@flanksource/clicky-ui/expressions`, or the optional React playground from `@flanksource/clicky-ui/expressions/playground`. The language entry registers CEL, Go templates, JSONPath, and templates embedded in YAML, JSON, or text without importing the playground UI. See [the expressions guide](./docs/expressions.md).

UI subpaths that render icons are intended for browser bundlers such as Vite, Rollup, Webpack, Rspack, and Bun's bundler. The Iconify React packages expose `.jsx` modules and CSS imports, so plain Node `import`/`require` of icon-heavy subpaths is not a supported verification target.

### Cloud and Kubernetes resource icons

The offline icon entrypoint includes 12 cloud resource glyphs with AWS, Azure, and Google Cloud badges, plus 39 Kubernetes Community glyphs. Cloud resources use a shared semantic palette; Kubernetes glyphs have a bare two-tone variant and a blue-and-white octagon variant.

```tsx
import {
  UiCloudVmAws,
  UiKubePod,
  UiKubePodOctagon,
  resourceIconPalette,
} from "@flanksource/clicky-ui/icons";

<UiCloudVmAws size={24} title="AWS virtual machine" />;
<UiKubePod size={24} title="Pod" />;
<UiKubePodOctagon size={24} title="Pod" />;
```

`size` sets both dimensions and defaults to `1em`. `title` supplies the accessible name; omit it when adjacent text already labels the icon. `resourceIconPalette` provides primary/accent colors for compute, network, config, policy, storage, and security. Runtime names such as `cloud-vm-aws` and `kube-pod-octagon` resolve through `clickyIconProvider`.

The resource catalog lives in `scripts/resource-icon-catalog.ts`. Background variants use `Square`, `Circle`, `Octagon`, or `Shield` suffixes; provider variants use `Aws`, `Azure`, or `Gcp`. Run `pnpm --filter @flanksource/clicky-ui download:icons` to vendor missing sources, then `pnpm --filter @flanksource/clicky-ui build:icons:force` to regenerate components, exports, runtime registrations, and `NOTICE.md`. Kubernetes artwork is pinned to the upstream commit recorded in the catalog and retained under `icons/svg/kubernetes`. The Foundations/Resource Icons Storybook gallery shows the complete catalog.

### IntelliJ icon catalog

Import the offline components from `@flanksource/clicky-ui/icons`:

```tsx
import {
  UiBreakpoint,
  UiMessageQueue,
  UiSqlPrimaryKey,
} from "@flanksource/clicky-ui/icons";
```

The `jb-site:` entries in `icons/icon-selections.json` resolve against the [IntelliJ icon catalog](https://intellij-icons.jetbrains.design/data.json). Run `pnpm --filter @flanksource/clicky-ui download:icons` after changing selections, then `pnpm --filter @flanksource/clicky-ui build:icons:force`. The downloader checks each catalog path and requires an Apache 2.0 header in every downloaded SVG. It stores URL-fetched sources from JetBrains, Iconify, and other providers under `icons/svg/remote`; generated React components are built from those local files. The per-component source list is in `NOTICE.md`.

Downloaded IntelliJ icon ZIPs can be imported with `pnpm --filter @flanksource/clicky-ui exec tsx scripts/import-jetbrains-zips.ts <download-dir> <since-ISO> --licensed-only`. The command extracts each light/dark pair into `icons/svg/downloaded`, adds `programming` selections, and writes `icons/jetbrains-download-audit.json` for the processed archives. Use `--include-without-header` instead to explicitly include pairs without an embedded Apache header. Those pairs use `jb-download-unverified:` source IDs and appear in the audit's `withoutHeader` list; their license is not verified by the import. Both SVG directories are offline build inputs; `remote` distinguishes URL-fetched artwork from ZIP-extracted artwork. Rebuild with `build:icons:force` after importing. Each concept has a preferred `Ui<Concept>` icon and numbered alternatives such as `UiFunction1` and `UiFunction2`. Imported icons have matching `Dark` variants, while existing preferred components keep their artwork. `programmingIconCatalog` supplies typed concept, variation, color-role, and header-status metadata for palette pages.

Markdown and code highlighting use optional peer dependencies (`marked`, `shiki`, and `@shikijs/*`). Install them in applications that render those components.

## Tailwind preset

Tailwind CSS v4 consumers can load the preset through its compatibility directive:

```css
/* src/styles.css */
@config "../tailwind.config.ts";
@import "tailwindcss";
```

```ts
// tailwind.config.ts
import preset from "@flanksource/clicky-ui/tailwind-preset";

export default {
  presets: [preset],
};
```

The preset wires up:

- Theme tokens via `[data-theme="light" | "dark"]` attributes on `<html>`.
- Density variants via `[data-density="compact" | "comfortable" | "spacious"]`.
- Spacing utilities (`gap-density-2`, `p-density-4`, etc.) scaled by the active density.
- Semantic colour tokens, including `text-negative` for negative money amounts (distinct from `destructive`).

## Develop against the source from another app

A Vite app next to this checkout can run clicky-ui from source, so that saving a component hot-reloads the app. Load the plugin from the checkout, only when you want source mode:

```ts
import path from "node:path";
import { pathToFileURL } from "node:url";

const checkout = path.resolve(__dirname, "../../clicky-ui/packages/ui");

export default defineConfig(async ({ command }) => {
  const clicky = command === "serve" && (await import(pathToFileURL(path.join(checkout, "scripts/clicky-dev.ts")).href)).clickyDev({ checkout });
  return { plugins: [clicky, tailwindcss(), react()] };
});
```

The plugin derives its aliases from the `exports` in `package.json`, shares the app's copies of React and other peers, and lets Vite serve the checkout. Its aliases take precedence over any the app declares for `@flanksource/clicky-ui`, so remove those. `react-grab`, the browser runtime files, schemas and lint plugins still come from the installed package. `tsc` in the app also reads the installed package's types. Node must be able to load TypeScript (22.18 or later).

## Theme source for Tailwind v4 hosts

`styles.css` is precompiled. An application that runs its own Tailwind v4 build and scans Clicky UI's classes should import `theme.css` instead, so every token the components use (including `bg-table-header` and the density-driven table padding) compiles in the host:

```css
/* src/index.css */
@import "tailwindcss";
@import "@flanksource/clicky-ui/theme.css";
@source "../node_modules/@flanksource/clicky-ui/dist";

/* Optional: host values declared after the import win. */
@theme {
  --color-primary: var(--color-emerald-700);
}

/* Component surfaces and `body` read the raw variables, so map those too. */
:root,
[data-theme] {
  --primary: var(--color-primary);
}
```

`theme.css` also generates the Tailwind text and background colours that Clicky's Go renderers emit at runtime, which no source scan can find. Do not import both `styles.css` and `theme.css`.

## Theming

```tsx
const { theme, resolvedTheme, setTheme } = useTheme();
const { density, setDensity } = useDensity();
```

Both hooks persist their choice to `localStorage` under `clicky-ui-theme` / `clicky-ui-density`. Add this inline script to `<head>` to avoid FOUC:

```html
<script>
  (function () {
    try {
      var t = localStorage.getItem("clicky-ui-theme") || "system";
      var d = localStorage.getItem("clicky-ui-density") || "comfortable";
      var resolved =
        t === "system"
          ? window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light"
          : t;
      document.documentElement.setAttribute("data-theme", resolved);
      document.documentElement.setAttribute("data-density", d);
    } catch (_) {}
  })();
</script>
```

## Multiplexing SSE streams

Browsers cap HTTP/1.1 at six connections per host, shared across tabs, so an app that opens one native `EventSource` per topic can starve its own fetches. `createEventHub` returns an `EventSourceFactory` that multiplexes every stream the hooks open (`useTaskRun`, `usePrompts`, `useLogTail`, ...) over one real connection to a server events endpoint (such as clicky's `sse.Hub`). Wrap the tree in `EventSourceProvider` once:

```tsx
import {
  EventSourceProvider,
  createEventHub,
} from "@flanksource/clicky-ui/hooks";

// Create the hub once at module scope so every render shares one connection.
// `buildId` is the build the page was served with (e.g. from a <meta> tag);
// when the server's hello reports a different build the page reloads once.
// Omit it (or pass null) to never reload.
const eventHub = createEventHub({
  buildId: document.querySelector<HTMLMetaElement>('meta[name="app-build"]')
    ?.content,
});

root.render(
  <EventSourceProvider value={eventHub}>
    <App />
  </EventSourceProvider>,
);
```

Options: `url` (default `/api/events`), `buildId` (`string | null`), and `onBuildMismatch` (default `window.location.reload()`). Each hub keeps its own connection, so two hubs never share state.

## Lint rules

The package ships opt-in [oxlint](https://oxc.rs/docs/guide/usage/linter/js-plugins.html)
rules that keep consuming projects on clicky-ui's components, overlays, theming
and icons instead of rebuilding them by hand.

Install oxlint in the consuming project. If the project does not already depend
on `@flanksource/clicky-ui`, add that as the normal runtime dependency too:

```bash
pnpm add @flanksource/clicky-ui
pnpm add -D oxlint
```

Then enable the JS plugin in the consumer's `.oxlintrc.json`:

```json
{
  "jsPlugins": [
    {
      "name": "clicky-ui",
      "specifier": "@flanksource/clicky-ui/oxlint-plugins"
    }
  ],
  "rules": {
    "clicky-ui/prefer-clicky-components": "warn",
    "clicky-ui/no-adhoc-overlay": "error",
    "clicky-ui/prefer-tailwind-classes": "warn",
    "clicky-ui/prefer-theme-tokens": "error",
    "clicky-ui/prefer-clicky-icons": "warn"
  }
}
```

Add a package script that runs oxlint over the consumer source:

```json
{
  "scripts": {
    "lint:clicky-ui": "oxlint -c .oxlintrc.json src --deny-warnings"
  }
}
```

The `specifier` form resolves through the package export. In a local sibling
checkout, or if the package export is not available to your toolchain, point the
plugin directly at the file instead:

```json
{
  "jsPlugins": [
    "./node_modules/@flanksource/clicky-ui/oxlint-plugins/clicky-ui.js"
  ]
}
```

The rules flag rebuilt primitives (`<button>`, `<table>`, …), ad-hoc dialogs and
arbitrary z-index, hand-rolled inline styles, hardcoded colors / raw theme
storage access, and icons imported from unapproved libraries or faked with
emoji. See [`oxlint-plugins/README.md`](./oxlint-plugins/README.md) for the full
guide.

## Resizable comment rails and detail tabs

Wrap a sidebar in `CommentRail` to get a persistent, accessible right-edge pane. Pointer dragging, arrow keys, Shift+arrows and Home/End resize within 280–640px, constrained by the surrounding document. Use `stacked` to follow a host's narrow-layout breakpoint. Optional `width` and `onWidthChange` make the width controlled; otherwise the origin-wide preference persists in localStorage. FileReview exposes the corresponding `sidebarWidth` and `onSidebarWidthChange` props and preserves independent document/rail scrolling.

```tsx
import { CommentRail, CommentSidePanel } from "@flanksource/clicky-ui/comments";

<CommentRail>
  <CommentSidePanel
    className="w-full"
    previewLines={3}
    detailTabs={[
      { id: "capture", label: "Capture", render: thread => <Capture comment={thread[0]!} /> },
      { id: "agents", label: "Agents", render: thread => <ThreadAgents comments={thread} /> },
    ]}
  />
</CommentRail>
```

`previewLines` limits rendered body lines and exposes Show more / Show less only on overflow. Maximized bodies are always full. `detailTabs` are host-owned slots mounted only while selected; keep network and application context in those adapters. `onMaximizedChange(open)` lets an embedded host coordinate its available space. The same options pass through CommentThread, CommentThreadList and FileReview's `comments` configuration. Maximized threads retain the existing reply draft in a pinned footer across tabs and failed sends. `threadToMarkdown` serializes a thread for Copy; to preview it, add a `detailTabs` entry that renders it (for example with `Markdown` from `@flanksource/clicky-ui/data`), so the comments surface never pulls in the Markdown/streamdown pipeline.

`AgentIdentity` from `@flanksource/clicky-ui/chat` accepts `model`, `provider`, `effort` and an optional fallback `label`. It reuses the provider colors, short model formatter and effort glyph catalog. `AgentIdentityProvider` supplies known runtime metadata by `identityId` without changing stored comment authors. Unknown identities/effort remain visible rather than being guessed. The interactive `Comments/Review details` Storybook story demonstrates rails, previews, detail tabs and scrolling drafts.

## Comments in an external document

`CommentProvider` accepts `onScrollToAnchor(anchor, options)` and `getAnchorTop(anchor)` for hosts whose annotated document lives outside the rail's frame. `onScrollToAnchor` must return whether the anchor is available and navigation was dispatched; `getAnchorTop` returns its current viewport offset, or `null` when unavailable. Supplying a navigation delegate replaces local DOM scrolling. Without these callbacks the provider retains its registered-element behavior. Use `CommentSidePanel` with `focusedAlignment="flow"` for a detached rail, and synchronize selection and highlighting through `useCommentContext`.

```tsx
<CommentProvider
  comments={comments}
  config={config}
  initialRailMode="all"
  getAnchorTop={(anchor) => documentAnchors.get(anchor)?.top ?? null}
  onScrollToAnchor={(anchor, options) => {
    if (!documentAnchors.has(anchor)) return false;
    annotatedWindow.postMessage(
      { type: "scroll", anchor, options },
      annotatedOrigin,
    );
    return true;
  }}
>
  <CommentSidePanel focusedAlignment="flow" />
</CommentProvider>
```

The host owns message validation, comment persistence and mutation callbacks. See the playground bookmarklet for an origin-checked bridge and an external-page review surface.

## License

Apache-2.0
