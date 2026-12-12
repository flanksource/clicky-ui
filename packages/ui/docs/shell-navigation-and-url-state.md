# Shell navigation, tabs, error boundaries, URL state and surface tokens

Everything here is props-only and works on React 18 and 19. URL work goes through the `RouterAdapter` (`RouterProvider`, `useBrowserRouter`, `useMemoryRouter`), never a router package directly.

## RouterAdapter `search` and `hash`

`RouterAdapter` gained two optional fields next to `pathname`: `search` (the query string with its leading `?`, or `""`) and `hash`. `useBrowserRouter` and `useMemoryRouter` supply both. A host that builds its own adapter (for example from react-router) must pass `location.search` and `location.hash` to use `useUrlState`, `useUrlTableState` or `Tabs urlParam`; those throw a clear error when `search` is missing rather than guessing.

## AppShell navigation

### `match` on a nav item

Without `match` the shell highlights only items whose `active` flag the host sets, as before. With it, the shell derives the highlight from the adapter's pathname:

```tsx
navSections={[
  {
    items: [
      { key: "rates", label: "Rates", to: "/rates", match: "exact" },
      { key: "preview", label: "Rate preview", to: "/rates/preview", match: "exact" },
      { key: "templates", label: "Templates", to: "/templates", match: ["/templates", "/template-editor/:name"] },
    ],
  },
]}
```

- `"exact"`: the pathname equals `to`. A trailing slash, the query and the fragment are ignored.
- `"prefix"`: the pathname is `to` or below it, on a segment boundary (`/rates` matches `/rates/preview`, not `/rates-archive`). A `to` of `/` only matches `/`.
- `string[]`: route patterns, any of which matches. `:name` is one segment; a trailing `*` is the rest. An empty array throws.
- An explicit `active` always wins, and external links are never active.

`match` works in the list and tree variants, in groups, and in a collapsed rail.

### `order` in the list variant

`order` on a section or group lists child keys (items and groups) and now applies to both variants and to a collapsed rail. Unlisted children follow in the default order: items before groups in the list variant, groups before items in the tree variant. A key that matches no child, or repeats, throws.

### Collapse-aware `sidebarFooter`

`sidebarFooter` accepts `(collapsed: boolean) => ReactNode`, like `sidebar`. The footer is centred in the collapsed rail, so return a compact form. A plain node is hidden while the rail is collapsed (it was laid out for the expanded width). The mobile drawer always renders the expanded form.

### `contentErrorBoundary`

`<AppShell contentErrorBoundary>` wraps the main content in an inline `ErrorWrapper` keyed on the adapter's pathname. A page crash leaves the rail, header and any chat widget usable, and navigating to another route recovers. Pass an object (`onError`, `onReset`, `renderFallback`, extra `resetKeys`) to customise it. Keep the root `ErrorWrapper` for crashes outside the content area.

## ErrorWrapper

- `resetKeys`: when any entry changes (`Object.is`) after the boundary caught an error, it retries its children. A change that arrives together with the crash does not reset. `onReset({ previous, next })` is called first.
- `variant="inline"`: fills the region it sits in with a `<section>`; the default `"page"` takes the viewport in a `<main>`.
- The fallback and the stack trace use theme tokens (`destructive`, `muted`, `foreground`), not fixed colour shades.

## Tabs

`Tabs` is now a WAI-ARIA tablist: a roving tabindex (only the selected tab is tabbable), ArrowLeft/ArrowRight with wrapping, Home and End move focus and selection, and disabled tabs are really `disabled` (skipped by the keyboard, not clickable). The strip scrolls horizontally instead of wrapping when the tabs do not fit, and the selected tab is scrolled into view. `className` now styles the wrapper around the scrolling tablist.

```tsx
<Tabs tabs={tabs} value={tab} onChange={setTab} idPrefix="company" aria-label="Company sections" />
<TabPanel idPrefix="company" id="contacts" active={tab === "contacts"}>…</TabPanel>
```

`idPrefix` gives each tab `id="<idPrefix>-tab-<id>"` and `aria-controls="<idPrefix>-panel-<id>"`; set it only when you render a `TabPanel` for every tab. To keep the selection in the query string, drop `value`/`onChange` and bind a param:

```tsx
<Tabs tabs={tabs} urlParam="tab" aria-label="Company sections" />
```

The first enabled tab (or `defaultValue`) is selected while the param is absent and is left out of the URL. An id in the URL that matches no tab throws.

## URL state hooks

```ts
const [tab, setTab] = useUrlState("tab", { defaultValue: "overview" });
const [page, setPage] = useUrlState<number>("page", { defaultValue: 1, parse: Number, serialize: String });
setTab("history");                       // pushes a history entry
setTab("history", { replace: true });    // replaces it (use while typing)
```

Setting the default value removes the key. A `parse` that throws surfaces as `useUrlState("page"): cannot parse "abc": …`. Two writes issued in the same event handler compose instead of the second discarding the first. The rest of the query string and the fragment are preserved.

```ts
const { state, setSearch, setSort, setPage, setPageSize, setFilter, update } = useUrlTableState({
  prefix: "runs",        // optional: runs.q, runs.sort, runs.page, runs.size, runs.f.<filter>
  defaultPageSize: 25,
});
// state: { search, sort: {key, dir} | null, page (zero-based), pageSize, filters: Record<string, string[]> }
```

URL keys: `q`, `sort` (`-key` is descending), `page` (one-based in the URL, zero-based in `state` so it plugs into `DataTable`'s `pagination.onPageChange`), `size`, and one repeated `f.<filter>` parameter per selected value. `setSearch` replaces history; every other setter pushes. Changing the search, sort, page size or a filter resets the page; `update({...})` applies several fields in one navigation. A non-positive `page` or `size` in the URL throws.

## useUnsavedChangesGuard

```ts
const { confirmNavigation } = useUnsavedChangesGuard(dirty, { message: "Discard your edits?" });
```

While `dirty`, closing or reloading the tab triggers the browser's leave-page prompt. The `RouterAdapter` has no navigation-blocking seam, so in-app navigation is not intercepted: route cancel buttons and programmatic navigation through `confirmNavigation()`, which returns `true` when nothing is dirty or the user agreed (it asks with `window.confirm` unless you pass `confirm: (message) => boolean`, e.g. one backed by your own dialog). Browser Back is not interceptable either. `ProfileEditor` uses this hook.

## Surface tokens and table density

New CSS variables in `styles/tokens.css`, mirrored as Tailwind utilities (v4 `@theme inline`) and in `tailwind-preset.ts` (v3):

| Variable | Utility | Default |
|---|---|---|
| `--table-header-bg` | `bg-table-header` | `var(--muted)` |
| `--filter-bar-bg` | `bg-filter-bar` | `var(--background)` |
| `--shell-content-bg` | `bg-shell-content` | `var(--background)` |
| `--table-cell-px`, `--table-cell-py` | `px-table-cell-x`, `py-table-cell-y` | per density |
| `--table-head-px`, `--table-head-py` | `px-table-head-x`, `py-table-head-y` | per density |

The padding variables are set by each `[data-density]` value (compact, comfortable, spacious), so `DensitySwitcher` changes table padding without a host overriding `th`/`td` selectors. To retheme, set the variable (for example `:root { --table-header-bg: var(--accent); }`). `FilterBar` and `AppShell`'s main region already read their tokens; `DataTable` must switch its header and cell padding to these utilities to follow them.

## Context badge tones

`ContextTypeConfig` entries accept `tone: "info" | "success" | "warning" | "danger" | "neutral"` in place of hand-written palette classes. Tones read the theme's `--clicky-*` semantic ramps, so they follow dark mode and host re-theming. `className` is appended after the tone and can refine it.
