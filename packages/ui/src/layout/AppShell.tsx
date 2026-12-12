import { useEffect, useState, type ReactNode } from "react";
import { cn } from "../lib/utils";
import { Icon, type StaticIconComponent } from "../data/Icon";
import { UiArrowLeft, UiClose, UiMenu, UiSidebar } from "../icons";
import { useEscapeLayer } from "../overlay/modalStack";
import type { DropdownMenuItem } from "../overlay/DropdownMenu";
import { SplitPane } from "./SplitPane";
import { AppShellSlotOutlines } from "./AppShell.debug";
import { NavSections } from "./AppShell.nav";
import { useGroupCollapsed } from "./useGroupCollapsed";
import type { AppShellNavDrag } from "./AppShell.nav.drag";
import { contentWidthClassName, type ContentWidth } from "./content-width";
import { ErrorWrapper, type ErrorWrapperProps } from "../components/ErrorWrapper";
import { useRouter } from "../rpc/router";

// AppShell is a sidebar-first application shell. The full-height DARK nav rail
// owns the brand + collapse toggle and renders grouped nav sections; the top bar
// (search, actions) sits to the RIGHT of the rail — there is no full-width top
// bar when a rail is present. With no rail, the top bar spans full width. The
// body carries a fixed bodyHeader + bodyActions row over an optional
// bodySidebar | body-main split (body-main scrolls; bodySidebar — e.g. a tree —
// scrolls independently via a resizable SplitPane).

export type AppShellNavItem = {
  /** Additional searchable text for a tree destination. */
  searchText?: string;
  /** Stable key; also the React key. */
  key: string;
  /** Visible label (hidden when the rail is collapsed). */
  label: ReactNode;
  /** Leading icon (icon name or component). */
  icon?: string | StaticIconComponent;
  /** Highlights the item as the current location. Wins over `match` when set. */
  active?: boolean;
  /**
   * Derives `active` from the RouterAdapter's pathname instead of the host
   * computing it. Ignored when `active` is set; absent means the item is never
   * highlighted by the shell (the previous behaviour).
   *
   * - `"exact"`: the pathname equals `to` (trailing slash and query ignored).
   * - `"prefix"`: the pathname is `to` or below it (`/rates` matches `/rates/preview`
   *   but not `/rates-archive`). A `to` of `/` only matches `/`.
   * - `string[]`: route patterns, any of which matches. `:name` matches one
   *   segment and a trailing `*` matches the rest, e.g. `["/template-editor/:name"]`.
   *   An empty list throws.
   */
  match?: "exact" | "prefix" | string[];
  /** Routing destination; rendered as an anchor via the RouterAdapter. */
  to: string;
  /** Opens `to` in a new tab. */
  external?: boolean;
  /** Trailing adornment (count, status dot). */
  badge?: ReactNode;
  /** Actions opened by right-click, the Context Menu key, or Shift+F10. */
  contextMenu?: DropdownMenuItem[];
  /** Accessible label for the context menu. Defaults to `<label> actions`. */
  contextMenuLabel?: string;
};

export type AppShellNavGroup = {
  /** Stable key; also the key its collapsed state persists under. */
  key: string;
  /** Group heading rendered on the toggle row. */
  label: string;
  /** Leading icon (icon name or component). */
  icon?: string | StaticIconComponent;
  /** Trailing adornment (aggregate count, status dot). */
  badge?: ReactNode;
  /** Actions opened from the group heading's context menu. */
  contextMenu?: DropdownMenuItem[];
  /** Accessible label for the context menu. Defaults to `<label> actions`. */
  contextMenuLabel?: string;
  /** Folded on first render until the user toggles it. */
  defaultCollapsed?: boolean;
  /**
   * Keeps the group open regardless of stored state, so a deep-linked
   * destination can never hide under a folder the user collapsed earlier.
   * Set it on the active item's ancestors.
   */
  forceExpanded?: boolean;
  items: AppShellNavItem[];
  /**
   * Nested sub-groups, rendered after `items` at one further indent. Groups
   * nest arbitrarily, so a backend hierarchy deeper than two levels does not
   * have to be flattened to fit the rail.
   */
  groups?: AppShellNavGroup[];
  /**
   * Render order of this group's children, as keys of `items` and `groups`,
   * interleaving the two. Honoured by both nav variants. Children whose keys
   * are omitted follow, items before groups in the list variant and groups
   * before items in the tree variant; a key matching no child (or repeated)
   * throws.
   */
  order?: string[];
  /** Fetch immediate children when expanded; errors remain visible and can be retried by reopening. */
  loadChildren?: () => Promise<{ groups?: AppShellNavGroup[]; items: AppShellNavItem[]; order?: string[] }>;
  /**
   * Invalidates this group's loaded children: when it changes while the group
   * is open, only this group re-fetches. Falls back to the section's
   * `childrenVersion` when unset.
   */
  version?: string | number;
  /**
   * Makes the group's own heading row a destination as well as a disclosure:
   * the label becomes a nav link and the chevron sits beside it as a separate
   * control. Needed wherever a node is both a folder and a leaf — e.g. a
   * profile named `jms` that is runnable *and* the parent of `jms.incoming`.
   */
  item?: AppShellNavItem;
};

export type AppShellNavSection = {
  /** Invalidate open lazy groups without resetting expansion or focus. */
  childrenVersion?: string | number;
  /**
   * Re-fetch a lazy group's children every time it is reopened. Defaults to
   * true; set false to keep loaded children until a version change.
   */
  reloadOnOpen?: boolean;
  /** Show a loading message instead of an empty tree while data is being fetched. */
  loading?: boolean;
  /** Optional controlled search for tree navigation. */
  search?: { value: string; onChange: (value: string) => void; label?: string };
  /** Section heading; collapses to a divider when the rail is collapsed. */
  label?: string;
  /**
   * Turns the heading into a disclosure that folds the section's items and
   * groups away, persisted under `section:<label>` in the group storage key.
   * Needs a `label` (it is the control) and is ignored while the rail is
   * collapsed to icons, where there is no heading to toggle and hiding
   * destinations would strand them.
   */
  collapsible?: boolean;
  /** With `collapsible`, folded on first render until the user toggles it. */
  defaultCollapsed?: boolean;
  /**
   * With `collapsible`, keeps the section open regardless of stored state, so
   * the active destination is never hidden under a heading the user folded
   * earlier. Set it on the section that holds the active item.
   */
  forceExpanded?: boolean;
  items?: AppShellNavItem[];
  /** Collapsible groups rendered after the flat items. High-cardinality
   *  clusters (provider surfaces, per-ledger journals) belong here so they can
   *  be folded away; a collapsed rail flattens them back to plain items. */
  groups?: AppShellNavGroup[];
  /**
   * Render order of the section's children, as keys of `items` and `groups`,
   * interleaving the two. Honoured by both variants (and by a collapsed rail,
   * which flattens groups in place). Absent keeps the default: items before
   * groups in the list variant, groups before items in the tree variant.
   * Children whose keys are omitted follow in that default order; a key
   * matching no child (or repeated) throws.
   */
  order?: string[];
  /**
   * How the groups read.
   *
   * `"list"` (the default) renders groups as navigation rows with a trailing
   * disclosure and indented children. Section labels provide the cluster headings.
   *
   * `"tree"` styles headings as ordinary nav rows, because in a tree a folder
   * sits at the same level as its sibling destinations: a group carrying an
   * `item` renders as a link either way, so an uppercase heading beside it
   * would make two nodes of the same kind look like different things.
   */
  variant?: "list" | "tree";
  /**
   * Makes the section's rows draggable onto one another, so a hierarchy can be
   * rearranged in place. The section stays the boundary — a row never lands in
   * a different section — and the consumer owns what a move means. Ignored
   * while the rail is collapsed, where there are no folder rows to aim at.
   */
  drag?: AppShellNavDrag;
};

export type AppShellProps = {
  // ── Top bar (right of the rail; full width when no rail) ─
  /** Brand mark / wordmark. Shown in the rail header when a rail is present, else in the top bar. */
  brand?: ReactNode;
  /** Inline primary nav (e.g. tabs) shown after the brand in the top bar. */
  nav?: ReactNode;
  /** Centered search slot; grows to fill and is width-capped. */
  search?: ReactNode;
  /** Right-aligned cluster (icon buttons, settings/org picker, …). */
  actions?: ReactNode;
  /** Compact action cluster used in the mobile header. Defaults to `actions`. */
  mobileActions?: ReactNode;
  /** Optional second top-bar row for filters / bulk actions. */
  toolbar?: ReactNode;
  /** Max width of the centered search slot. Defaults to 28rem. */
  searchMaxWidth?: string | number;

  // ── Left nav rail (dark, collapsible, fixed width) ───────
  /** Declarative nav sections rendered into the rail (collapse-aware). */
  navSections?: AppShellNavSection[];
  /** Custom sidebar content; receives the collapsed flag. Overrides navSections. */
  sidebar?: ReactNode | ((collapsed: boolean) => ReactNode);
  /** Pinned below the rail header (e.g. a context switcher). */
  sidebarHeader?: ReactNode;
  /**
   * Pinned to the bottom of the rail (version, account). A function receives
   * the collapsed flag, like `sidebar`, so it can render a compact icon form
   * and is centred in the collapsed rail. A plain node is hidden while the
   * rail is collapsed — it was laid out for the expanded width. The mobile
   * drawer always renders the expanded form.
   */
  sidebarFooter?: ReactNode | ((collapsed: boolean) => ReactNode);
  /** Show the collapse toggle. Defaults to true when a rail is present. */
  collapsible?: boolean;
  /** Initial collapsed state (uncontrolled). */
  defaultCollapsed?: boolean;
  /** localStorage key persisting the collapsed state. */
  collapsedStorageKey?: string;
  /** localStorage key persisting per-group collapsed state. */
  groupCollapsedStorageKey?: string;
  /** Expanded rail width in px. Defaults to 240. */
  sidebarWidth?: number;
  /** Collapsed rail width in px. Defaults to 56. */
  collapsedWidth?: number;
  /** Accessible label for the mobile navigation drawer. Defaults to "Navigation". */
  mobileSidebarLabel?: string;

  // ── Body ─────────────────────────────────────────────────
  /** Fixed header row, left side (breadcrumb, title, tabs). */
  bodyHeader?: ReactNode;
  /** Fixed header row, right side (entity actions) — same row as bodyHeader. */
  bodyActions?: ReactNode;
  /** Optional independent-scroll pane (e.g. a tree). Renders a SplitPane vs body-main. */
  bodySidebar?: ReactNode;
  /** bodySidebar width as a percent when present. Defaults to 24. */
  bodySplit?: number;
  /**
   * Pages a narrow body (under 48rem) between bodySidebar and body-main
   * instead of stacking them: only this pane shows, full height. A list/detail
   * host passes "main" while an item is selected and "sidebar" otherwise.
   * Wide layouts always show both panes.
   */
  bodyPane?: "sidebar" | "main";
  /** With `bodyPane="main"`, a narrow body shows a back bar that calls this (e.g. to clear the selection). */
  onBodyBack?: () => void;
  /** Label of the narrow back bar. Defaults to "Back". */
  bodyBackLabel?: string;
  /** Main content (body-main); fills the remaining space and scrolls. */
  children: ReactNode;
  /** Centers content at responsive wide breakpoints, or allows it to fill the workspace. */
  contentWidth?: ContentWidth;
  /**
   * Wraps the main content in an inline {@link ErrorWrapper} that resets when
   * the RouterAdapter's pathname changes, so a page crash leaves the rail,
   * header and any chat widget usable and navigating away recovers. Pass an
   * object to add `onError`, `onReset`, a custom `renderFallback`, or extra
   * `resetKeys` (appended after the pathname).
   */
  contentErrorBoundary?:
    | boolean
    | Pick<ErrorWrapperProps, "onError" | "onReset" | "renderFallback" | "resetKeys">;

  /**
   * Outlines every slot in its own colour and labels it with its `data-slot`
   * name — a layout-debugging aid for working out which region owns a given
   * area or scrollbar. Uses `outline`, so enabling it does not shift layout.
   */
  debugSlots?: boolean;

  className?: string;
  headerClassName?: string;
  toolbarClassName?: string;
  sidebarClassName?: string;
  bodyHeaderClassName?: string;
  contentClassName?: string;
};

function readStored(key: string | undefined): string | null {
  if (!key || typeof window === "undefined") return null;
  return window.localStorage.getItem(key);
}

const DEFAULT_GROUP_COLLAPSE_KEY = "clicky-ui:app-shell:groups";

function ContentBoundary({
  boundary,
  children,
}: {
  boundary: true | Exclude<AppShellProps["contentErrorBoundary"], boolean | undefined>;
  children: ReactNode;
}) {
  const { pathname } = useRouter();
  const { resetKeys = [], ...rest } = boundary === true ? {} : boundary;
  return (
    <ErrorWrapper variant="inline" resetKeys={[pathname, ...resetKeys]} {...rest}>
      {children}
    </ErrorWrapper>
  );
}

export function AppShell(props: AppShellProps) {
  const {
    brand,
    nav,
    search,
    actions,
    mobileActions,
    toolbar,
    searchMaxWidth = "28rem",
    navSections,
    sidebar,
    sidebarHeader,
    sidebarFooter,
    collapsible = true,
    defaultCollapsed = false,
    collapsedStorageKey,
    groupCollapsedStorageKey,
    sidebarWidth = 240,
    collapsedWidth = 56,
    mobileSidebarLabel = "Navigation",
    bodyHeader,
    bodyActions,
    bodySidebar,
    bodySplit = 24,
    bodyPane,
    onBodyBack,
    bodyBackLabel = "Back",
    children,
    contentWidth = "contained",
    contentErrorBoundary,
    debugSlots = false,
    className,
    headerClassName,
    toolbarClassName,
    sidebarClassName,
    bodyHeaderClassName,
    contentClassName,
  } = props;

  const hasSidebar = sidebar !== undefined || (navSections?.length ?? 0) > 0;
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [collapsed, setCollapsed] = useState(
    () =>
      readStored(collapsedStorageKey) === "true" ||
      (readStored(collapsedStorageKey) === null && defaultCollapsed),
  );

  useEffect(() => {
    if (collapsedStorageKey && typeof window !== "undefined")
      window.localStorage.setItem(collapsedStorageKey, String(collapsed));
  }, [collapsed, collapsedStorageKey]);

  useEscapeLayer(mobileSidebarOpen, () => setMobileSidebarOpen(false));

  // One instance for the rail AND the mobile drawer: both render NavSections,
  // and per-render state behind a shared storage key would desync.
  const groupState = useGroupCollapsed(
    groupCollapsedStorageKey ?? DEFAULT_GROUP_COLLAPSE_KEY,
  );

  const railWidth = collapsed ? collapsedWidth : sidebarWidth;
  const hasTopBar =
    (!hasSidebar && brand !== undefined) ||
    nav !== undefined ||
    search !== undefined ||
    actions !== undefined ||
    mobileActions !== undefined ||
    toolbar !== undefined;
  const hasMobileHeader = hasSidebar;
  const hasBodyHeader = bodyHeader !== undefined || bodyActions !== undefined;
  const effectiveContentWidth =
    bodySidebar === undefined ? contentWidth : "full";
  const renderSidebarContent = (
    collapsedValue: boolean,
    onNavigate?: () => void,
  ) =>
    typeof sidebar === "function"
      ? sidebar(collapsedValue)
      : sidebar !== undefined
        ? sidebar
        : navSections && (
            <NavSections
              sections={navSections}
              collapsed={collapsedValue}
              groupState={groupState}
              {...(onNavigate ? { onNavigate } : {})}
            />
          );
  const renderSidebarFooter = (collapsedValue: boolean) =>
    typeof sidebarFooter === "function"
      ? sidebarFooter(collapsedValue)
      : collapsedValue
        ? null
        : sidebarFooter;
  const railFooter = hasSidebar ? renderSidebarFooter(collapsed) : null;
  const drawerFooter = hasSidebar && mobileSidebarOpen ? renderSidebarFooter(false) : null;
  const content = contentErrorBoundary ? (
    <ContentBoundary boundary={contentErrorBoundary}>{children}</ContentBoundary>
  ) : (
    children
  );

  return (
    <div
      className={cn("@container/app-shell flex h-full min-h-0 w-full bg-background", className)}
      {...(debugSlots ? { "data-debug-slots": "true" } : {})}
    >
      {debugSlots && <AppShellSlotOutlines />}
      {hasSidebar && (
        <aside
          data-slot="app-shell-sidebar"
          data-collapsed={collapsed}
          style={{ width: railWidth }}
          className={cn(
            "hidden shrink-0 flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 @3xl/app-shell:flex",
            sidebarClassName,
          )}
        >
          <div
            className={cn(
              "flex h-14 shrink-0 items-center border-b border-sidebar-border",
              collapsed
                ? "justify-center px-2"
                : "justify-between px-density-3",
            )}
          >
            {!collapsed && brand && (
              <div
                data-slot="app-shell-brand"
                className="flex min-w-0 items-center gap-2"
              >
                {brand}
              </div>
            )}
            {collapsible && (
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              >
                <Icon icon={UiSidebar} className="h-4 w-4" />
              </button>
            )}
          </div>
          {sidebarHeader && (
            <div
              data-slot="app-shell-sidebar-header"
              className="shrink-0 border-b border-sidebar-border px-density-3 py-density-2"
            >
              {sidebarHeader}
            </div>
          )}
          <div className="min-h-0 flex-1 overflow-y-auto py-density-2">
            {renderSidebarContent(collapsed)}
          </div>
          {railFooter && (
            <div
              data-slot="app-shell-sidebar-footer"
              className={cn(
                "mt-auto shrink-0 border-t border-sidebar-border py-density-2",
                collapsed ? "flex justify-center px-2" : "px-density-3",
              )}
            >
              {railFooter}
            </div>
          )}
        </aside>
      )}

      <div
        data-slot="app-shell-column"
        className="@container/app-content flex min-h-0 min-w-0 flex-1 flex-col"
      >
        {(hasTopBar || hasMobileHeader) && (
          <header
            data-slot="app-shell-header"
            className="shrink-0 border-b border-border bg-card"
          >
            <div
              className={cn(
                hasSidebar
                  ? "flex flex-wrap items-center gap-density-2 px-density-3 py-density-2 @3xl/app-shell:h-14 @3xl/app-shell:flex-nowrap @3xl/app-shell:gap-density-3 @3xl/app-shell:px-density-4 @3xl/app-shell:py-0"
                  : // Wraps rather than squeezing. The nav shrinks and the
                    // actions cluster does not, so on a laptop a full actions
                    // row left the nav a sliver — every tab but the first
                    // scrolled out of sight. A second line costs 44px and only
                    // appears when the row genuinely cannot fit.
                    "flex min-h-14 flex-wrap items-center gap-density-3 px-density-4",
                headerClassName,
              )}
            >
              {hasSidebar && (
                <button
                  type="button"
                  aria-label={`Open ${mobileSidebarLabel}`}
                  title={mobileSidebarLabel}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-accent @3xl/app-shell:hidden"
                  onClick={() => setMobileSidebarOpen(true)}
                >
                  <Icon icon={UiMenu} className="h-4 w-4" />
                </button>
              )}
              {brand && (
                <div
                  data-slot="app-shell-brand"
                  className={cn(
                    "min-w-0 items-center gap-density-2",
                    hasSidebar ? "flex flex-1 @3xl/app-shell:hidden" : "flex shrink-0",
                  )}
                >
                  {brand}
                </div>
              )}
              {nav && (
                <div
                  data-slot="app-shell-nav"
                  className={cn(
                    // The nav is the only header slot that both shrinks
                    // (min-w-0) and holds wide content, while the actions
                    // cluster beside it is shrink-0. Give a full actions row
                    // and this box collapses to a sliver — so it needs a guard,
                    // or its tabs paint straight over the toolbar next to it
                    // and both become unreadable. Scrolling keeps every tab
                    // reachable; overflowing keeps none of them.
                    "flex min-w-0 items-center overflow-x-auto",
                    hasSidebar && "order-3 basis-full @3xl/app-shell:order-none @3xl/app-shell:basis-auto",
                  )}
                >
                  {nav}
                </div>
              )}
              {search !== undefined && (
                <div
                  data-slot="app-shell-search"
                  className={cn(
                    "flex min-w-0 flex-1 justify-center",
                    hasSidebar &&
                      "order-2 basis-full @3xl/app-shell:order-none @3xl/app-shell:basis-auto @3xl/app-shell:flex-1",
                  )}
                >
                  <div className="w-full" style={{ maxWidth: searchMaxWidth }}>
                    {search}
                  </div>
                </div>
              )}
              {search === undefined && (
                <div
                  className={cn("flex-1", hasSidebar && "hidden @3xl/app-shell:block")}
                />
              )}
              {(actions !== undefined ||
                (hasSidebar && mobileActions !== undefined)) && (
                <div
                  data-slot="app-shell-actions"
                  className={cn(
                    "flex shrink-0 items-center gap-density-2",
                    // Below md the cluster must never be wider than the
                    // phone: a shrink-0 row that overflows widens the layout
                    // viewport, and then every fixed overlay on the page
                    // loses its right edge. Let it shrink and scroll its own
                    // contents instead, the same guard the nav slot has.
                    "@max-3xl/app-shell:min-w-0 @max-3xl/app-shell:max-w-full @max-3xl/app-shell:shrink @max-3xl/app-shell:overflow-x-auto",
                    hasSidebar && "order-1 ml-auto @3xl/app-shell:order-none @3xl/app-shell:ml-0",
                  )}
                >
                  {!hasSidebar || mobileActions === undefined ? (
                    actions
                  ) : (
                    <>
                      <div className="hidden items-center gap-density-2 @3xl/app-shell:flex">
                        {actions}
                      </div>
                      <div className="flex items-center gap-density-2 @3xl/app-shell:hidden">
                        {mobileActions}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
            {toolbar && (
              <div
                data-slot="app-shell-toolbar"
                className={cn(
                  "flex flex-wrap items-center gap-density-2 border-t border-border bg-muted px-density-3 py-density-2 @3xl/app-shell:px-density-4",
                  toolbarClassName,
                )}
              >
                {toolbar}
              </div>
            )}
          </header>
        )}

        {hasBodyHeader && (
          <div
            data-slot="app-shell-body-header"
            className={cn(
              "shrink-0 border-b border-border bg-card",
              bodyHeaderClassName,
            )}
          >
            <div
              data-slot="app-shell-body-header-content"
              data-content-width={effectiveContentWidth}
              className={cn(
                "flex flex-col items-stretch gap-density-2 px-density-3 py-density-2 @3xl/app-shell:flex-row @3xl/app-shell:items-start @3xl/app-shell:justify-between @3xl/app-shell:gap-density-3 @3xl/app-shell:px-density-4",
                contentWidthClassName(effectiveContentWidth),
              )}
            >
              <div className="min-w-0 flex-1">{bodyHeader}</div>
              {bodyActions && (
                <div
                  data-slot="app-shell-body-actions"
                  className="flex shrink-0 flex-wrap items-center gap-density-2"
                >
                  {bodyActions}
                </div>
              )}
            </div>
          </div>
        )}

        {bodySidebar !== undefined ? (
          <SplitPane
            stackOnMobile
            {...(bodyPane ? { mobilePane: bodyPane === "sidebar" ? "left" : "right" } : {})}
            className="min-h-0 flex-1"
            defaultSplit={bodySplit}
            minLeft={12}
            minRight={30}
            left={
              <div data-slot="app-shell-body-sidebar" className="h-full">
                {bodySidebar}
              </div>
            }
            right={
              <div className="flex h-full min-h-0 min-w-0 flex-col">
                {bodyPane === "main" && onBodyBack && (
                  <div
                    data-slot="app-shell-body-back"
                    className="shrink-0 border-b border-border px-density-2 @3xl/split-pane:hidden"
                  >
                    <button
                      type="button"
                      onClick={onBodyBack}
                      className="inline-flex min-h-11 items-center gap-density-2 rounded-md px-density-2 text-sm font-medium text-muted-foreground hover:text-foreground"
                    >
                      <Icon icon={UiArrowLeft} className="h-4 w-4" />
                      {bodyBackLabel}
                    </button>
                  </div>
                )}
                <main
                  data-slot="app-shell-main"
                  className={cn(
                    "min-h-0 min-w-0 flex-1 overflow-auto bg-shell-content",
                    contentClassName,
                  )}
                >
                  {content}
                </main>
              </div>
            }
            {...(bodyPane ? {} : { leftClass: "max-h-[40vh]" })}
          />
        ) : (
          <main
            data-slot="app-shell-main"
            className={cn(
              "min-h-0 min-w-0 flex-1 overflow-auto bg-shell-content",
              contentClassName,
            )}
          >
            <div
              data-slot="app-shell-content"
              data-content-width={contentWidth}
              className={cn(contentWidthClassName(contentWidth), "h-full")}
            >
              {content}
            </div>
          </main>
        )}
      </div>
      {hasSidebar && mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-50 @3xl/app-shell:hidden"
          role="presentation"
          onClick={() => setMobileSidebarOpen(false)}
        >
          <div className="absolute inset-0 bg-black/40" />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={mobileSidebarLabel}
            className={cn(
              "relative z-10 flex h-full w-[min(20rem,85vw)] flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xl",
              sidebarClassName,
            )}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-sidebar-border px-density-3">
              {brand && (
                <div className="flex min-w-0 items-center gap-2">{brand}</div>
              )}
              <button
                type="button"
                aria-label={`Close ${mobileSidebarLabel}`}
                title="Close"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                onClick={() => setMobileSidebarOpen(false)}
              >
                <Icon icon={UiClose} className="h-4 w-4" />
              </button>
            </div>
            {sidebarHeader && (
              <div className="shrink-0 border-b border-sidebar-border px-density-3 py-density-2">
                {sidebarHeader}
              </div>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto py-density-2">
              {renderSidebarContent(false, () => setMobileSidebarOpen(false))}
            </div>
            {drawerFooter && (
              <div className="mt-auto shrink-0 border-t border-sidebar-border px-density-3 py-density-2">
                {drawerFooter}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
