---
name: clicky-ui
description: Conventions for building in @flanksource/clicky-ui — AppShell layout and its scroll/height contract, DataTable, clicky-rpc operation catalogs, theming, overlays, and the three testing layers. Use when adding or changing any component in packages/ui, composing an app shell around a table, wiring an OpenAPI-driven surface, or debugging why a shell/table does not fill or scroll correctly.
user-invocable: true
allowed-tools: [Read, Write, Edit, Bash, Glob, Grep]
---

# Building in clicky-ui

Domain-agnostic React library. New capabilities belong in `packages/ui/src/**` — never as a consumer
workaround, and never with app or brand concepts baked in. Extend via **extension functions and
slots**, not by hardcoding app knowledge.

Historical decisions live in `.agents/memory/*.md`; this skill is the prescriptive layer.

## Verify with

```bash
pnpm --filter @flanksource/clicky-ui build:icons   # src/icons/ is generated + gitignored
pnpm --filter @flanksource/clicky-ui check         # icons → tsc -b → oxlint
pnpm --filter @flanksource/clicky-ui exec vitest run <file>   # file-isolated
pnpm --filter storybook test                       # play tests, real chromium
```

`pnpm --filter @flanksource/clicky-ui test -- <file>` is **not** file-isolated — it runs everything
and buries your result in unrelated failures. Use `exec vitest run <file>`.

Layout and interaction changes are not done until seen in a browser. Drive it with **agent-browser**
(repo rule T-7 — not playwright/puppeteer/chrome-mcp), at **1366×768, 3840×2160 and 390×844**, plus
1920×1080 and 2560×1440 when the layout has panes or density tiers. The `responsive-design` skill has the
full viewport matrix, the layout rules and the gavel lint prompts.

---

## AppShell

`packages/ui/src/layout/AppShell.tsx`. Sidebar-first shell. Top bar renders **brand → nav → search
(centred, width-capped) → actions**; the body is a fixed `bodyHeader`/`bodyActions` row over an
optional `bodySidebar | children` split.

Slots: `brand`, `nav`, `search`, `actions`, `mobileActions`, `toolbar`, `navSections`/`sidebar`,
`sidebarHeader`, `sidebarFooter`, `bodyHeader`, `bodyActions`, `bodySidebar`, `children`.
There is **no `footer` slot**.

### The scroll contract — the thing people get wrong

*`<main>` must not scroll; the table's row region owns the scroll so the sticky header and the
pagination footer stay pinned.*

```tsx
<AppShell contentClassName="flex min-h-0 flex-col overflow-hidden p-density-4">
  <DataTable className="min-h-0 flex-1" … />
</AppShell>
```

`contentClassName` merges through `cn()` (tailwind-merge), so `overflow-hidden` beats `<main>`'s
default `overflow-auto`. Every ancestor in the chain needs `min-h-0` or the flex child refuses to
shrink.

### Height: `h-full` collapses without a definite ancestor

`height: 100%` against an auto-height parent falls back to auto. In Storybook, `layout: "fullscreen"`
gives the decorator an `h-dvh` box (`apps/storybook/.storybook/preview.tsx`), so a story wrapper can
use `h-full`. Elsewhere (kitchen-sink demos), self-bound with an explicit height — the demo host wraps
each demo in a padded div with no height.

Use `dvh` when you need viewport height without a height chain; it is viewport-relative.

### Debugging layout

Every slot carries `data-slot="app-shell-*"`. Pass `debugSlots` to outline each in its own colour with
a label. It uses `outline`, not `border`, so switching it on does not shift the layout you are
measuring.

### Do / Don't

- **Do** let the host own page titles, breadcrumbs and actions. Breadcrumbs go in `nav` (before
  `search`); page title in `bodyHeader`; entity actions in `bodyActions`.
- **Don't** let a child component invent a page header — that produces duplicate `<h1>`s.
- **Don't** reach for a fixed `max-h-*` to "fix" a table that grows unbounded. That fakes the
  contract; fix the `min-h-0` / `overflow-hidden` chain instead.

---

## DataTable

`packages/ui/src/data/DataTable.tsx`.

- **The sticky header is not a prop.** `<thead>` is always `sticky top-0 z-10`. A fixed header only
  needs a **bounded height** — see the scroll contract above.
- **Pagination is presentational.** `DataTable` never slices `data`; the caller pages and passes
  `total`. Without `total` you lose "Page X of Y".
- `virtualize` windows the **DOM**, not the data: reach for it above ~200 rows. It composes with both
  `pagination` and `infinite`, and grouping, select-all and counts still see every filtered row.
  Column widths are pinned on first measure so they do not shift as you scroll.
- Bound height either by a flex parent (`min-h-0 flex-1`) or `scrollContainerClassName="max-h-…"`.
- Consumer adapters stay thin: empty states and column inference belong consumer-side.
- **Theme follows `<ThemeProvider>`.** Omit `theme` and the table re-themes when the app toggles
  (no `ThemedDataTable` wrapper needed). A `theme` prop is read on every render, never copied once.
- **Money is `kind: "amount"`**, not a local renderer: `amount: { format, sign?, currency?, placeholder? }`.
  `format(magnitude, currency)` is the app's (Intl, symbols); the column owns right-alignment,
  `tabular-nums`, no wrapping, the sign convention (`minus` | `parentheses` | `drcr`) and the
  `text-negative` token (not `destructive`). Also exported standalone as `Money`.
  Any `align: "right"` column gets `tabular-nums` automatically.
- **`summaryRow` vs `footer`.** `summaryRow={{ label, cells: { [columnKey]: node | ({ rows }) => node } }}`
  is a totals row aligned to the columns (a `<tfoot>`, pinned at the bottom, filtered rows only);
  `footer` is the free-form strip beneath the table.
- **One bulk bar for many tables:** `selectionBar={false}` drops the table's own cluster (and rejects
  `selectionActions`); mount a single `SelectionActionBar` (exported from `/data`) in the host.
- **Header/cell padding and the sticky header colour are tokens** (`px-table-head-x py-table-head-y`,
  `px-table-cell-x py-table-cell-y`, `bg-table-header`), themed per density in `tokens.css`; override the
  tokens, not component selectors.
- **Server-side groups: `LazyGroupTree`** (`/data`), not `grouping`. `grouping`/`groupingModes` bucket rows
  the table already holds and never pull rows from another page; when the host's API groups and counts,
  use `<LazyGroupTree loadGroup refreshKey columns getRowId …/>`:
  - `loadGroup(path, { cursor, page, pageSize, signal })` returns `{ kind: "groups", groups: {key,label,count,meta?}[], total }`
    or `{ kind: "rows", rows, total, nextCursor? }`. `path` is the keys from the root (`[]` = top level), so depth
    comes from the host, not a prop. Each group pages on its own with "Load more"; an empty page while
    `total` says more exists is an error, not a loop.
  - Expansion is controlled with `expanded` / `onExpandedChange` (record keyed by `lazyGroupPathKey(path)`, URL-safe).
    `defaultExpanded(group, { path, depth, siblings })` can open a lone group.
  - A changed `refreshKey` (filters, group-by, sort) refetches **open** groups' first page and keeps their old rows
    on screen; collapsed groups refetch when next opened. Expansion never resets: remount or clear `expanded` to start over.
  - Leaves are one `DataTable` each with `selectionBar={false}`: mount a single `SelectionActionBar` in the host.
    `selection={{ selectedRowIds, onSelectionChange, matchedTotal, selectedScopeId, onSelectScope }}` gives each
    leaf scopes narrowest-first (its group, its ancestors, everything matched) with ids from `lazyGroupScopeId(path)`
    (`"all"` = everything matched); `onSelectScope({ id, path, total })` lets the host resolve ids or record the scope.
  - `renderGroupMeta(group, { path, depth })` + `metaAlign` is the running-totals slot; `renderLeaf(leaf)` wraps the
    prepared `leaf.tableProps` (per-leaf queries, `getRowHref`).
- **Multi-level group-by picker: `DataTableGroupByPicker`** (`/data`): controlled `value: string[]` (outermost first),
  `options`, `onChange`, optional `minLevels`/`maxLevels`. Up/down/remove are buttons named after the field
  ("Move Ledger up"). An unknown or duplicate level throws; sanitize URL input before passing it. It is separate from
  the single-mode `groupingModes` select inside `DataTable`.
- **Bulk confirms can collect a reason:** `confirm: { message, reason: { label, required?, placeholder? } }` on a
  selection action renders the shared `ConfirmDialog`; the trimmed text arrives as `onSelect(context, { reason })`
  (a required reason keeps confirm disabled while blank; a confirm without `reason` still calls `onSelect(context)`).
- **`Badge` does not copy on click** unless you pass `clickToCopy`.

---

## Shell, URL state, editors and forms

Props-only, React 18/19. Detail: `packages/ui/docs/shell-navigation-and-url-state.md` and
`packages/ui/docs/editors-comments-and-forms.md` (mirrored in `apps/docs/.../guides/`); playground and
Monaco in `packages/ui/docs/expressions.md`.

- **`RouterAdapter` carries `search`/`hash`.** `useBrowserRouter`/`useMemoryRouter` supply them; a host
  adapter must pass `location.search`/`location.hash` or `useUrlState`, `useUrlTableState` and
  `Tabs urlParam` throw.
- **AppShell nav:** `match: "exact" | "prefix" | string[]` on an item derives the highlight from the pathname
  (explicit `active` wins). `order` on a section/group applies to list and tree variants and the collapsed
  rail; an unknown or repeated key throws. `sidebarFooter` may be `(collapsed) => ReactNode`; a plain node is
  **hidden when the rail is collapsed**, so pass the function form for anything that must stay usable.
  `contentErrorBoundary` wraps the content in an inline `ErrorWrapper` keyed on the pathname.
- **`ErrorWrapper`:** `resetKeys` retries children when an entry changes after a crash (`onReset({ previous, next })`);
  `variant="inline"` fills its region instead of the viewport.
- **`Tabs`** is a real WAI-ARIA tablist (roving tabindex, arrows/Home/End, disabled tabs truly `disabled`, horizontal
  scroll). `idPrefix` + `<TabPanel idPrefix id active>` pair tabs and panels; `urlParam="tab"` (instead of
  `value`/`onChange`) binds the selection to the query string, and an unknown id in the URL throws.
- **`useUrlState(key, { defaultValue, parse?, serialize? })`** returns `[value, set(value, { replace? })]`; the
  default removes the key; `parse` throwing surfaces. **`useUrlTableState({ prefix?, defaultPageSize? })`** owns
  `q`/`sort`/`page`/`size`/`f.<filter>` (page is zero-based in state, one-based in the URL) for `DataTable` props.
- **`useUnsavedChangesGuard(dirty, { message?, confirm? })`** installs `beforeunload` while dirty and returns
  `{ confirmNavigation }`; in-app navigation is not interceptable, so route cancel/navigate through it. Never
  hand-roll a `beforeunload` listener.
- **Theme tokens:** `bg-table-header`, `bg-filter-bar`, `bg-shell-content`, `px/py-table-cell-*`, `px/py-table-head-*`
  (tokens.css + tailwind-preset). `ThemeProvider` honours `defaultTheme` (and `storageKey`) until the user stores a choice.
  `ContextTypeConfig.tone` (`info|success|warning|danger|neutral`) replaces hand-written palette classes on context badges.
- **`MdxEditorField`** (`/mdx-editor`): `ref` handle (`getMarkdown`/`setMarkdown`/`focus`/`insertMarkdown`, also on the
  source fallback), `fullHeight`, `wrapEditor`, line-aware parse errors, and `onError({ kind: "parse" | "load", … })`;
  a failed chunk import shows Retry and keeps the source editable.
- **`CommentProvider`** takes `loading`, `error`, `onRetry`; `CommentSidePanel` shows them instead of "No open comments".
- **`FileDropzone`** (`accept`, `maxSize`, `upload(file, { onProgress, signal })`, `onUploaded`, `multiple`): per-file
  progress, cancel, Retry; rejected files never reach `upload`.
- **`KeyValueField`** (`value`/`onChange`, `output: "record" | "entries"`, `onValidityChange`, `renderValue`): `onChange`
  is not called while a row is invalid (duplicate key, value without key).
- **`KeyValueList`:** `layout="grid"` for record-detail sections, `hideEmpty` drops null/""/"—" values (keeps 0/false).
- **`JsonSchemaForm` custom controls:** an extension's `formats` renderer also matches a field's `x-clicky-component`;
  it receives `fieldId`, `readOnly`, `ctx.instancePath`; a registered `format` wins when both match.
- **`ConfirmDialog`/`useConfirm`:** `reason={{ label?, placeholder?, required? }}` adds a text field; `onConfirm(reason)`
  gets the trimmed text; `confirmWithReason()` resolves `{ reason } | null`.
- **`FieldDiff`** (`/data`): before/after table for structured records (`rows`, `columnLabels`, `renderValue`); use
  `CodeDiff` for text.
- **Monaco** (`MonacoEditor`): `theme` (otherwise follows `ThemeProvider`), `options`, `minLines`/`maxLines`
  auto-height, `overflowWidgets="floating"`, `completions` + `completionTriggerCharacters` (one shared provider
  per language). **`ExpressionPlayground`** takes host `languages` (`PlaygroundLanguage.evaluate`,
  `registerEditorLanguage`, `themes`), `renderResult` and `tabs`; `useEvaluation` is the generic debounce/abort/stale
  hook under `useEvaluator`.

---

## Operation catalogs (clicky-rpc)

`packages/ui/src/rpc/`. OpenAPI + `x-clicky` metadata drives the UI.

### The client is an interface — mock it

`OperationsApiClient` (`useOperations.ts`) needs only `getOpenAPISpec()` and `executeCommand()`, and
is passed as a **prop**. Stories and tests supply an object literal; see
`packages/ui/src/rpc/rpc-story.fixtures.ts` (`FAKE_CLIENT`) and the per-surface fixtures beside it.
rpc components need a react-query `QueryClientProvider`.

### Pagination needs BOTH roles

`parametersToFormConfig` only builds a pagination config when the operation declares **both** an
`x-clicky.role: "limit"` **and** a `role: "offset"` parameter. Declare only `limit` and the footer
silently never renders. Response side: `ExecutionResponse.pagination = {total, limit, offset}`, which
the real client parses from `X-Total-Count` / `X-Page-Limit` / `X-Page-Offset`; a fake client sets the
field directly. `dataTablePaginationFromForm` (`formMetadata.ts`) adapts it to `DataTablePagination`.

`OperationCommandPage` only threads pagination when the op is **GET + autoRun**, and its refetch loop
is debounced ~250 ms — allow for that in tests.

### The catalog renders no page header

`OperationCatalog` deliberately renders **no title, eyebrow or description** — headers and breadcrumbs
are the host's to define. It renders results, and optionally lets the host relocate its two button
clusters:

```tsx
<OperationCatalog
  viewToggleContainer={navActionsHost}   // table/endpoint switcher → shell top-bar actions
  actionsContainer={bodyActionsHost}     // collection actions (Create) → shell bodyActions
/>
```

Both fall back to inline rendering when `null`, so existing consumers are unaffected. Supply targets
as callback refs held in **state** (`const [host, setHost] = useState<HTMLElement|null>(null)`), so
attaching the node triggers the render that mounts the portal.

**Why portals and not a render-prop:** the shell slot is rendered *above* the catalog in the tree, so
nodes returned in place cannot move upward. And `OperationActionBar` owns its dialog state and closes
over the catalog's live filters and list query — detaching it severs both. This mirrors
`SessionViewer`'s `menuContainer`, the repo's established child→ancestor pattern.

---

## Cross-cutting conventions

**Icons.** Never a raw Iconify name string (a custom oxlint rule forbids it). Use a generated `Ui*`
component or `<Icon name="…">`. To add one: add a row to `packages/ui/icons/icon-selections.json` and
re-run `build:icons` — never hand-write a file under `src/icons/` (generated + gitignored).

**Theming.** Bind shadcn HSL triples with `@theme inline`, never plain `@theme` (plain evaluates
`var()` at build time and silently drops the token). `dark:` compiles to `prefers-color-scheme` in
dist — for custom dark colours use `[[data-theme=dark]_&]:`.

**Density.** `density-*` utilities only emit **integer** keys. For half-steps use the default scale
(`py-1.5`, `gap-1.5`), not `density-1.5`.

**Dynamic CSS.** Compute via inline `style`, never a *dynamic* arbitrary class — a consumer's Tailwind
only generates arbitrary classes it can scan from the published dist. Static classes are fine. Same
reason overlays take `style={{ zIndex }}` from `overlay/zIndex.ts` and never `z-[N]`.

**Overlays.** Reuse `overlay/modalStack.ts`: `useModalStack` (depth/stacking), `useEscapeLayer`
(topmost layer owns Escape, one layer per press), `useFloatingZIndex` (float above any open modal).
Build a bespoke portal only when `Modal` genuinely cannot fit — `Modal` centres its panel, focuses the
dialog element rather than an input, forces body padding, and pins an inline max-height, none of which
are overridable.

**TypeScript.** `exactOptionalPropertyTypes` is on: pass optional props with a conditional spread
(`{...(x !== undefined ? { x } : {})}`), never `prop={undefined}`. Also `noUncheckedIndexedAccess` —
index access is `T | undefined`; fail fast rather than defaulting silently. Use `import type`.

**Fast refresh.** A `.tsx` may not export both a component and a constant/function
(`react/only-export-components`). Put shared constants in a `.ts` file or keep them module-local.

**Dependencies.** Check `pnpm-lock.yaml`, not just the `pnpm-workspace.yaml` catalog — the catalog
lists packages that were never installed (`cmdk` is catalogued, unused, and absent from the lock).
House style hand-rolls overlays on `@floating-ui/react`; the package ships only two Radix primitives.

### These conventions are machine-enforced

`packages/ui/oxlint-plugins/` ships custom rules — also published for **consumer** repos as
`@flanksource/clicky-ui/oxlint-plugins`, so downstream projects can enforce the same discipline
without copying anything (see its `README.md`). Read the rule before working around a violation; each
one names the seam you should be using:

| Rule | Enforces |
|---|---|
| `clicky-ui-prefer-components` | Reuse clicky-ui components instead of rebuilding native DOM by hand |
| `clicky-ui-no-adhoc-overlay` | Use `Modal` instead of hand-rolled dialog markup |
| `clicky-ui-no-direct-z-index` | Use overlay components or `useFloatingZIndex`, not raw z-index |
| `clicky-ui-prefer-theme` | Theme tokens + theme/density hooks, not hardcoded colours or raw storage |
| `clicky-ui-prefer-tailwind` | Tailwind utilities, not hand-rolled static inline styles |
| `clicky-ui-prefer-icons` / `no-iconify-names` | Approved icon sources and components — no name strings, no emoji |

Note the interaction with the dynamic-CSS rule above: `prefer-tailwind` targets *static* inline
styles. Genuinely computed values (a `clamp()`, a z-index from the scale) still belong in `style`.

Per repo policy, never silence one of these by editing lint-ignore config — change the source.

---

## Testing

Three layers — match the layer to the change:

1. **Unit** (vitest + jsdom), colocated `*.test.tsx`. Pure logic and rendering.
2. **Storybook play** (`*.stories.tsx`, real headless chromium). Interaction and behaviour.
3. **E2E** (Playwright) against the kitchen-sink.

New components conventionally ship `Component.tsx`, `.test.tsx`, `.stories.tsx`, and a React
kitchen-sink demo registered in `apps/kitchen-sink/src/demo-catalog.tsx`.

Gotchas that will cost you an hour each:

- **Portaled content lives in `document.body`.** Scope with `within(document.body)`, not
  `within(canvasElement)`.
- **Play functions auto-run on story load.** Opening a story by hand means racing it — a story whose
  play navigates will not be sitting where you left it.
- **Global hotkeys register on `document`.** `fireEvent.keyDown(window, …)` will not reach them.
- **jsdom lacks `scrollIntoView` and `URL.createObjectURL`.** Guard optional DOM APIs in the
  component rather than crashing a consumer's test run.
- Use `satisfies Meta<typeof X>` and a `title` of `"Category/Name"`.

---

## Do / Don't summary

| Do | Don't |
|---|---|
| Put new shared capability in `packages/ui/src` | Work around a gap in the consumer |
| Extend via extension functions / slots / portals | Hardcode app or brand concepts |
| Let the host own titles, breadcrumbs, page actions | Render a page header from a nested component |
| Bound height with `min-h-0` + `overflow-hidden` | Cap a table with a fixed `max-h-*` |
| `style={{ zIndex }}` from `overlay/zIndex.ts` | `z-[N]` or dynamic arbitrary classes |
| Generated `Ui*` icons via `icon-selections.json` | Raw Iconify name strings; hand-written icon files |
| Conditional spread for optional props | `prop={undefined}` |
| Reuse `modalStack` for Escape/z-index | A parallel overlay stack |
| Verify in a browser at both resolutions | Ship layout changes reviewed only as a diff |
| Delete and replace the old path | Keep a fallback "in case", or a deprecated alias |
