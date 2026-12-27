import { type CSSProperties } from "react";
import { ResizeHandle } from "./ResizeHandle";
import { UiChevronDown, UiChevronRight } from "../icons";
import { cn } from "../lib/utils";
import {
  WORKSPACE_COLLAPSED_RAIL_WIDTH,
  WORKSPACE_DEFAULT_SIDE_WIDTH,
  resolveBottomHeightBounds,
  type WorkspaceLayoutState,
  type WorkspacePaneSpec,
  type WorkspaceSideArrangement,
} from "./Workspace.model";

export type WorkspaceUpdate = (
  change: (current: WorkspaceLayoutState) => WorkspaceLayoutState,
) => void;

/**
 * Which headers sit under the workspace's absolutely positioned top-right
 * controls, and from which width: the center pane in the stacked layout, then
 * whichever pane owns the top-right corner once the regions sit side by side
 * (the first right pane while the right side is shown, otherwise the center).
 */
export type WorkspaceTopRightReserve = "always" | "stacked" | "wide";

const TOP_RIGHT_RESERVE_CLASS: Record<WorkspaceTopRightReserve, string> = {
  always: "pr-[var(--workspace-top-right-reserve,0px)]",
  stacked:
    "pr-[var(--workspace-top-right-reserve,0px)] @3xl/workspace:pr-2",
  wide: "@3xl/workspace:pr-[var(--workspace-top-right-reserve,0px)]",
};

/** `"wide"` rails the header only once the regions sit side by side; narrower, it stays a full-width row. */
type PaneCompact = boolean | "wide";

const COMPACT_CLASS = {
  header: {
    always: "min-h-12 flex-col flex-nowrap px-1 py-2",
    wide: "@3xl/workspace:min-h-12 @3xl/workspace:flex-col @3xl/workspace:flex-nowrap @3xl/workspace:px-1 @3xl/workspace:py-2",
  },
  toggle: { always: "flex-col", wide: "@3xl/workspace:flex-col" },
  label: {
    always: "[writing-mode:vertical-rl]",
    wide: "@3xl/workspace:[writing-mode:vertical-rl]",
  },
} as const;

const COMPACT_WIDE_TRAILING_CLASS = "@3xl/workspace:hidden";

type PaneViewProps = {
  pane: WorkspacePaneSpec;
  collapsed: boolean;
  compact: PaneCompact;
  /** Fills the full height of a column once collapsed, so its rail runs the whole side. */
  fillColumn?: boolean;
  reserveTopRight?: WorkspaceTopRightReserve | undefined;
  onToggle: () => void;
};

function WorkspacePaneView({
  pane,
  collapsed,
  compact,
  fillColumn,
  reserveTopRight,
  onToggle,
}: PaneViewProps) {
  const mode = compact === "wide" ? "wide" : "always";
  const compactClass = (part: keyof typeof COMPACT_CLASS) =>
    compact ? COMPACT_CLASS[part][mode] : undefined;
  const headerContent = (
    <>
      {pane.collapsible !== false &&
        (collapsed ? (
          <UiChevronRight className="size-3.5 shrink-0" />
        ) : (
          <UiChevronDown className="size-3.5 shrink-0" />
        ))}
      {pane.slots?.headerLeading}
      {pane.icon && (
        <span className="flex size-4 shrink-0 items-center justify-center">
          {pane.icon}
        </span>
      )}
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-xs font-semibold",
          compactClass("label"),
        )}
      >
        {pane.label}
      </span>
    </>
  );

  return (
    <section
      data-testid={`workspace-pane-${pane.id}`}
      className={cn(
        "flex min-h-0 min-w-0 flex-col overflow-hidden bg-background",
        collapsed ? "shrink-0" : "flex-1",
        collapsed && fillColumn && "@3xl/workspace:flex-1",
        pane.className,
      )}
    >
      {pane.showHeader !== false ? (
        <header
          className={cn(
            // A crowded header wraps its trailing slot onto a second row instead of clipping it.
            "flex min-h-9 shrink-0 flex-wrap items-center gap-x-1 border-b border-border bg-muted/40 px-2",
            compactClass("header"),
            reserveTopRight && TOP_RIGHT_RESERVE_CLASS[reserveTopRight],
          )}
        >
          {pane.collapsible === false ? (
            <div className="flex min-w-0 flex-[1_1_16rem] items-center gap-1.5">
              {headerContent}
            </div>
          ) : (
            <button
              type="button"
              className={cn(
                "flex min-w-0 flex-[1_1_16rem] items-center gap-1.5 rounded-sm text-left hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                compactClass("toggle"),
              )}
              aria-expanded={!collapsed}
              aria-label={`${collapsed ? "Expand" : "Collapse"} ${typeof pane.label === "string" ? pane.label : pane.id}`}
              onClick={onToggle}
            >
              {headerContent}
            </button>
          )}
          {compact !== true && pane.slots?.headerTrailing && (
            <div
              className={cn(
                "ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-1 py-0.5",
                compact && COMPACT_WIDE_TRAILING_CLASS,
              )}
            >
              {pane.slots.headerTrailing}
            </div>
          )}
        </header>
      ) : null}
      {!collapsed && (
        <div
          className={cn(
            "min-h-0 min-w-0 flex-1 overflow-auto",
            pane.contentClassName,
          )}
        >
          {pane.content}
        </div>
      )}
    </section>
  );
}

type SideRegionProps = {
  location: "left" | "right";
  panes: WorkspacePaneSpec[];
  /** "columns" lays the panes next to each other once the workspace is wide enough; "stack" divides one shared region. */
  arrangement: WorkspaceSideArrangement;
  state: WorkspaceLayoutState;
  update: WorkspaceUpdate;
  /** Applies to the pane that owns the top-right corner: the first pane of a stack, the last column of a right side. */
  reserveTopRight?: WorkspaceTopRightReserve;
  /** Lies over the center instead of taking its width, once the regions sit side by side. */
  overlay?: boolean;
};

const DEFAULT_COLUMN_MIN_WIDTH = 160;
const DEFAULT_COLUMN_MAX_WIDTH = 720;

/** A column's width while open; `collapsed` columns shrink to a rail. */
function columnWidth(pane: WorkspacePaneSpec, state: WorkspaceLayoutState) {
  if (state.collapsed[pane.id]) return WORKSPACE_COLLAPSED_RAIL_WIDTH;
  return (
    state.paneWidths[pane.id] ?? pane.width ?? WORKSPACE_DEFAULT_SIDE_WIDTH
  );
}

type SideColumnProps = {
  location: "left" | "right";
  pane: WorkspacePaneSpec;
  width: number;
  collapsed: boolean;
  reserveTopRight: WorkspaceTopRightReserve | undefined;
  update: WorkspaceUpdate;
};

/** One pane of a "columns" side: full width while stacked, its own resizable width once the regions sit side by side. */
function WorkspaceSideColumn({
  location,
  pane,
  width,
  collapsed,
  reserveTopRight,
  update,
}: SideColumnProps) {
  return (
    <div
      data-testid={`workspace-stack-${pane.id}`}
      style={{ "--workspace-pane-width": `${width}px` } as CSSProperties}
      className={cn(
        "relative flex min-h-0 flex-col @3xl/workspace:h-full @3xl/workspace:w-[var(--workspace-pane-width)] @3xl/workspace:flex-none",
        collapsed ? "shrink-0" : "flex-1",
      )}
    >
      <WorkspacePaneView
        pane={pane}
        collapsed={collapsed}
        compact={collapsed ? "wide" : false}
        fillColumn
        reserveTopRight={reserveTopRight}
        onToggle={() =>
          update((current) => ({
            ...current,
            collapsed: { ...current.collapsed, [pane.id]: !collapsed },
          }))
        }
      />
      {!collapsed && pane.resizable !== false && (
        <ResizeHandle
          orientation="vertical"
          value={width}
          min={pane.minWidth ?? DEFAULT_COLUMN_MIN_WIDTH}
          max={pane.maxWidth ?? DEFAULT_COLUMN_MAX_WIDTH}
          pointerFactor={location === "left" ? 1 : -1}
          label={`Resize ${typeof pane.label === "string" ? pane.label : pane.id}`}
          testId={`workspace-resize-pane-${pane.id}`}
          className={cn(
            "hidden @3xl/workspace:block",
            location === "left" ? "right-0" : "left-0",
          )}
          onChange={(nextWidth) =>
            update((current) => ({
              ...current,
              paneWidths: { ...current.paneWidths, [pane.id]: nextWidth },
            }))
          }
        />
      )}
    </div>
  );
}

export function WorkspaceSideRegion({
  location,
  panes,
  arrangement,
  state,
  update,
  reserveTopRight,
  overlay = false,
}: SideRegionProps) {
  if (panes.length === 0) return null;
  const columns = arrangement === "columns";
  const sideCollapsed = state.sideCollapsed[location];
  const allCollapsed = panes.every((pane) => state.collapsed[pane.id]);
  const width = sideCollapsed
    ? 0
    : columns
      ? panes.reduce((total, pane) => total + columnWidth(pane, state), 0)
      : allCollapsed
        ? WORKSPACE_COLLAPSED_RAIL_WIDTH
        : location === "left"
          ? state.leftWidth
          : state.rightWidth;
  const min = Math.max(...panes.map((pane) => pane.minWidth ?? 160));
  const max = Math.min(...panes.map((pane) => pane.maxWidth ?? 720));
  const canResize =
    !columns &&
    !sideCollapsed &&
    !allCollapsed &&
    panes.some((pane) => pane.resizable !== false);
  const style = { "--workspace-region-width": `${width}px` } as CSSProperties;
  // Open panes flex-share the region, so changing one pane's basis by d moves its
  // rendered edge by only d*(open-1)/open; scale the drag so the handle tracks the cursor.
  const openCount = panes.filter(
    (pane) => !(state.collapsed[pane.id] ?? false),
  ).length;
  const stackPointerFactor = openCount > 1 ? openCount / (openCount - 1) : 1;

  return (
    <aside
      data-testid={`workspace-region-${location}`}
      data-overlay={overlay || undefined}
      aria-hidden={sideCollapsed}
      style={style}
      className={cn(
        "relative order-2 flex min-h-0 w-full flex-col overflow-hidden border-border @3xl/workspace:order-none @3xl/workspace:h-full @3xl/workspace:w-[var(--workspace-region-width)]",
        location === "left"
          ? "@3xl/workspace:border-r"
          : "order-3 @3xl/workspace:border-l",
        // A grid area would be the overlay's containing block, so it is given none.
        overlay
          ? "bg-background @3xl/workspace:absolute @3xl/workspace:inset-y-0 @3xl/workspace:z-20 @3xl/workspace:max-w-full @3xl/workspace:shadow-xl"
          : "@3xl/workspace:row-span-2 @3xl/workspace:row-start-1",
        overlay
          ? location === "left"
            ? "@3xl/workspace:left-0"
            : "@3xl/workspace:right-0"
          : location === "left"
            ? "@3xl/workspace:col-start-1"
            : "@3xl/workspace:col-start-3",
        columns && "@3xl/workspace:flex-row",
        sideCollapsed && "hidden border-0 @3xl/workspace:flex",
      )}
    >
      {!sideCollapsed &&
        columns &&
        panes.map((pane, index) => (
          <WorkspaceSideColumn
            key={pane.id}
            location={location}
            pane={pane}
            width={columnWidth(pane, state)}
            collapsed={state.collapsed[pane.id] ?? false}
            reserveTopRight={
              index === (location === "right" ? panes.length - 1 : 0)
                ? reserveTopRight
                : undefined
            }
            update={update}
          />
        ))}
      {!sideCollapsed &&
        !columns &&
        panes.map((pane, index) => {
          const collapsed = state.collapsed[pane.id] ?? false;
          const nextPane = panes[index + 1];
          return (
            <div
              key={pane.id}
              data-testid={`workspace-stack-${pane.id}`}
              className={cn(
                "relative flex min-h-0 flex-col",
                collapsed ? "shrink-0" : "flex-1",
              )}
              style={
                !collapsed && state.stackHeights[pane.id] !== undefined
                  ? { flexBasis: `${state.stackHeights[pane.id]}px` }
                  : undefined
              }
            >
              <WorkspacePaneView
                pane={pane}
                collapsed={collapsed}
                compact={allCollapsed}
                reserveTopRight={index === 0 ? reserveTopRight : undefined}
                onToggle={() =>
                  update((current) => ({
                    ...current,
                    collapsed: { ...current.collapsed, [pane.id]: !collapsed },
                  }))
                }
              />
              {!collapsed &&
                nextPane &&
                pane.resizable !== false &&
                nextPane.resizable !== false && (
                  <ResizeHandle
                    orientation="horizontal"
                    // Seed from the pane's current flex basis (0 when unsized) so the
                    // drag starts where the divider actually is — no snap on first move.
                    value={state.stackHeights[pane.id] ?? 0}
                    min={pane.minHeight ?? 72}
                    max={pane.maxHeight ?? 640}
                    pointerFactor={stackPointerFactor}
                    label={`Resize ${typeof pane.label === "string" ? pane.label : pane.id}`}
                    testId={`workspace-resize-stack-${pane.id}`}
                    className="bottom-0 hidden @3xl/workspace:block"
                    onChange={(height) =>
                      update((current) => ({
                        ...current,
                        stackHeights: {
                          ...current.stackHeights,
                          [pane.id]: height,
                        },
                      }))
                    }
                  />
                )}
            </div>
          );
        })}
      {canResize && (
        <ResizeHandle
          orientation="vertical"
          value={width}
          min={min}
          max={max}
          pointerFactor={location === "left" ? 1 : -1}
          label={`Resize ${location} workspace panes`}
          testId={`workspace-resize-${location}`}
          className={cn("hidden @3xl/workspace:block", location === "left" ? "right-0" : "left-0")}
          onChange={(nextWidth) =>
            update((current) => ({
              ...current,
              [location === "left" ? "leftWidth" : "rightWidth"]: nextWidth,
            }))
          }
        />
      )}
    </aside>
  );
}

type SingleRegionProps = {
  pane: WorkspacePaneSpec;
  state: WorkspaceLayoutState;
  update: WorkspaceUpdate;
  reserveTopRight?: WorkspaceTopRightReserve;
  /** Measured workspace height the bottom pane's fractional bounds resolve against; 0 until measured. */
  workspaceHeight?: number;
  hidden?: boolean;
};

export function WorkspaceSingleRegion({
  pane,
  state,
  update,
  reserveTopRight,
  workspaceHeight = 0,
  hidden,
}: SingleRegionProps) {
  const collapsed = state.collapsed[pane.id] ?? false;
  const isBottom = pane.location === "bottom";
  const bounds = resolveBottomHeightBounds(pane, workspaceHeight);
  // A stored height can sit outside the range of a workspace that has since been resized.
  const bottomHeight = Math.max(bounds.min, Math.min(bounds.max, state.bottomHeight));
  const style =
    isBottom && !collapsed
      ? ({
          "--workspace-bottom-height": `${bottomHeight}px`,
        } as CSSProperties)
      : undefined;
  return (
    <div
      data-testid={`workspace-region-${pane.location}`}
      hidden={hidden}
      style={style}
      className={cn(
        "relative min-h-0 min-w-0 flex-col overflow-hidden",
        hidden ? "hidden" : "flex",
        isBottom
          ? "order-4 w-full border-t border-border @3xl/workspace:order-none @3xl/workspace:col-start-2 @3xl/workspace:row-start-2 @3xl/workspace:h-[var(--workspace-bottom-height)]"
          : "order-1 min-h-80 @3xl/workspace:order-none @3xl/workspace:col-start-2 @3xl/workspace:row-start-1 @3xl/workspace:min-h-0",
      )}
    >
      <WorkspacePaneView
        pane={pane}
        collapsed={collapsed}
        compact={false}
        reserveTopRight={reserveTopRight}
        onToggle={() =>
          update((current) => ({
            ...current,
            collapsed: { ...current.collapsed, [pane.id]: !collapsed },
          }))
        }
      />
      {isBottom && !collapsed && pane.resizable !== false && (
        <ResizeHandle
          orientation="horizontal"
          value={bottomHeight}
          min={bounds.min}
          max={bounds.max}
          pointerFactor={-1}
          label={`Resize ${typeof pane.label === "string" ? pane.label : pane.id}`}
          testId="workspace-resize-bottom"
          className="top-0 hidden @3xl/workspace:block"
          onChange={(bottomHeight) =>
            update((current) => ({ ...current, bottomHeight }))
          }
        />
      )}
    </div>
  );
}
