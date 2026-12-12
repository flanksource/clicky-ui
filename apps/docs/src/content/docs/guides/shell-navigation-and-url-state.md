---
title: Shell navigation and URL state
description: Active nav highlighting, accessible tabs, content error boundaries, URL-backed table state, unsaved-changes guards and themeable surfaces.
---

These primitives are props-only and work on React 18 and 19. Anything that touches the URL goes through the `RouterAdapter` (`RouterProvider`, `useBrowserRouter`, `useMemoryRouter`), so a host's own router owns navigation. `RouterAdapter` now carries optional `search` and `hash` beside `pathname`. The built-in adapters supply them; a host adapter (for example react-router) passes `location.search` and `location.hash`. The URL-state hooks throw if `search` is missing.

## Highlight the right nav item

Without `match` the shell highlights only items whose `active` flag the host sets. With it, the shell derives the highlight from the pathname.

```tsx
import { AppShell } from "@flanksource/clicky-ui/components";

<AppShell
  brand={<span>acme</span>}
  contentErrorBoundary
  navSections={[
    {
      label: "Pricing",
      order: ["rates", "financials", "templates"],
      items: [
        { key: "rates", label: "Rates", to: "/rates", match: "exact" },
        {
          key: "templates",
          label: "Templates",
          to: "/templates",
          match: ["/templates", "/template-editor/:name"],
        },
      ],
      groups: [
        {
          key: "financials",
          label: "Financials",
          items: [
            { key: "ledger", label: "Ledger", to: "/ledger", match: "prefix" },
          ],
        },
      ],
    },
  ]}
  sidebarFooter={(collapsed) =>
    collapsed ? <span>v1</span> : <span>Version 1.4.2</span>
  }
>
  <Routes />
</AppShell>;
```

- `match: "exact"` compares the pathname with `to`; `"prefix"` also matches below it on a segment boundary; a `string[]` is a list of route patterns (`:name` is one segment, a trailing `*` the rest). An explicit `active` always wins.
- `order` interleaves items and groups in the list variant too, and in a collapsed rail. Unlisted children follow, items before groups in the list variant.
- `sidebarFooter` may be a function of the collapsed flag. A plain node is hidden while the rail is collapsed.
- `contentErrorBoundary` wraps the page in an inline `ErrorWrapper` that resets when the pathname changes, so a crashing page leaves the rail and header usable.

## ErrorWrapper

`resetKeys` retries the children when any key changes after a crash, and `variant="inline"` fills its region instead of taking the viewport. The fallback uses theme tokens.

```tsx
<ErrorWrapper variant="inline" resetKeys={[pathname]}>
  <Page />
</ErrorWrapper>
```

## Tabs

`Tabs` is a keyboard-navigable ARIA tablist: a roving tabindex, arrow keys with wrapping, Home and End, truly disabled tabs, and horizontal scrolling when the strip overflows. Add `idPrefix` and `TabPanel` for `aria-controls`/`aria-labelledby`, or bind the selection to the query string.

```tsx
<Tabs tabs={tabs} urlParam="tab" aria-label="Company sections" />
```

## URL state

```tsx
import { useUrlState, useUrlTableState } from "@flanksource/clicky-ui/hooks";

const [tab, setTab] = useUrlState("tab", { defaultValue: "overview" });
const { state, setSearch, setSort, setPage, setFilter } = useUrlTableState({
  prefix: "runs",
});
```

`useUrlTableState` keeps search (`q`), sort (`sort=-amount` for descending), page (one-based in the URL, zero-based in `state`), page size (`size`) and filters (repeated `f.<name>`) in the query string. `setSearch` replaces history while you type; the others push. A value that fails to parse throws with the key and raw value.

## Unsaved changes

```tsx
const { confirmNavigation } = useUnsavedChangesGuard(dirty, {
  message: "Discard your edits?",
});
```

While `dirty`, closing or reloading the tab shows the browser's prompt. The `RouterAdapter` cannot block in-app navigation, so call `confirmNavigation()` before navigating away yourself.

## Surface tokens

Set these variables instead of overriding component selectors: `--table-header-bg`, `--filter-bar-bg`, `--shell-content-bg`, and the density-driven table padding `--table-cell-px`, `--table-cell-py`, `--table-head-px`, `--table-head-py` (set per `[data-density]`, so the density switcher resizes tables). Matching utilities are `bg-table-header`, `bg-filter-bar`, `bg-shell-content`, `px-table-cell-x`, `py-table-cell-y`, `px-table-head-x` and `py-table-head-y`.

## Context badge tones

`ContextTypeConfig` entries accept `tone: "info" | "success" | "warning" | "danger" | "neutral"` instead of raw Tailwind classes, and follow dark mode.
