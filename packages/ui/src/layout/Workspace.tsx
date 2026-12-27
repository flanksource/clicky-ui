import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { useElementSize } from "../hooks/use-element-size";
import { UiDotsVertical, UiFullscreen, UiFullscreenFilled, UiSidebar } from "../icons";
import { cn } from "../lib/utils";
import { DropdownMenu, type DropdownMenuItem } from "../overlay/DropdownMenu";
import { useEscapeLayer } from "../overlay/modalStack";
import {
  createWorkspaceLayoutState,
  readWorkspaceLayoutState,
  validateWorkspacePanes,
  writeWorkspaceLayoutState,
  type WorkspaceLayoutDefaults,
  type WorkspaceLayoutState,
  type WorkspacePaneLocation,
  type WorkspacePaneSpec,
  type WorkspaceSideArrangements,
  type WorkspaceSideLocation,
} from "./Workspace.model";
import {
  WorkspaceSideRegion,
  WorkspaceSingleRegion,
  type WorkspaceUpdate,
} from "./Workspace.regions";

export type {
  WorkspaceLayoutDefaults,
  WorkspaceLayoutState,
  WorkspacePaneLocation,
  WorkspacePaneSlots,
  WorkspacePaneSpec,
  WorkspaceSideArrangement,
  WorkspaceSideArrangements,
  WorkspaceSideLocation,
} from "./Workspace.model";

export type WorkspaceSlots = {
  topRightActions?: ReactNode;
};

export type WorkspaceProps = {
  panes: WorkspacePaneSpec[];
  value?: WorkspaceLayoutState;
  defaultValue?: WorkspaceLayoutDefaults;
  onValueChange?: (value: WorkspaceLayoutState) => void;
  storageKey?: string;
  slots?: WorkspaceSlots;
  /**
   * Sides the host holds collapsed for now, such as while the center shows something that needs the
   * full width: they render collapsed and lose their toggle, and the layout state keeps how they were.
   */
  collapsedSides?: WorkspaceSideLocation[];
  /**
   * How the panes of each side sit. "stack" (the default) divides one shared region; "columns" puts the
   * side's panes next to each other, each resizable on its own (widths live in `paneWidths`). Below the
   * workspace's `3xl` container width every side stacks.
   */
  sideArrangement?: WorkspaceSideArrangements;
  /**
   * Offers a command in the top-right menu that lays the workspace over the whole viewport, without the host's chrome
   * or the side and bottom regions, until toggled again or Escape. Defaults to true.
   */
  maximizable?: boolean;
  className?: string;
};

type WorkspaceSideToggle = {
  location: WorkspaceSideLocation;
  /** On screen, beside the center or over it. */
  shown: boolean;
  /** Collapsed in the layout, so showing it lays it over the center. */
  collapsed: boolean;
};

type WorkspaceTopRightProps = {
  sides: WorkspaceSideToggle[];
  slots?: WorkspaceSlots;
  onToggleSide: (side: WorkspaceSideToggle) => void;
  onDockSide: (location: WorkspaceSideLocation) => void;
  maximizable: boolean;
  maximized: boolean;
  onMaximizedChange: (maximized: boolean) => void;
  /** Receives the controls' width plus their inset (0 when there are none), so headers underneath can keep clear of them. */
  onReserve: (width: number) => void;
};

const TOP_RIGHT_BUTTON_CLASS =
  "inline-flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

// The controls float over the top-right corner, so the header beneath them has to
// know how much room they take; they are measured because `topRightActions`
// is arbitrary content.
function useReportedWidth(onReserve: (width: number) => void) {
  const [node, setNode] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!node) {
      onReserve(0);
      return;
    }
    const measure = () =>
      onReserve(Math.ceil(node.getBoundingClientRect().width) + 8);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
      onReserve(0);
    };
  }, [node, onReserve]);
  return setNode;
}

function WorkspaceTopRight({
  sides,
  slots,
  onToggleSide,
  onDockSide,
  maximizable,
  maximized,
  onMaximizedChange,
  onReserve,
}: WorkspaceTopRightProps) {
  const measureRef = useReportedWidth(onReserve);
  const items: DropdownMenuItem[] = [
    ...sides
      .filter((side) => side.collapsed)
      .map(({ location }) => ({
        label: `Dock ${location} side`,
        icon: UiSidebar,
        ...(location === "right" ? { iconClassName: "-scale-x-100" } : {}),
        onSelect: () => onDockSide(location),
      })),
    ...(maximizable
      ? [
          {
            label: maximized ? "Restore workspace" : "Maximize workspace",
            icon: maximized ? UiFullscreenFilled : UiFullscreen,
            ...(maximized ? { title: "Restore (Esc)" } : {}),
            onSelect: () => onMaximizedChange(!maximized),
          },
        ]
      : []),
  ];
  if (sides.length === 0 && items.length === 0 && !slots?.topRightActions)
    return null;
  return (
    <div
      ref={measureRef}
      data-slot="workspace-top-right"
      data-testid="workspace-top-right"
      className="absolute right-1 top-1 z-30 flex h-7 items-center gap-1 rounded bg-muted/90 px-1 shadow-sm backdrop-blur"
    >
      {slots?.topRightActions}
      {sides.map((side) => {
        const label = `${side.shown ? "Collapse" : "Expand"} ${side.location} side`;
        return (
          <button
            key={side.location}
            type="button"
            data-workspace-toggle={side.location}
            className={TOP_RIGHT_BUTTON_CLASS}
            aria-expanded={side.shown}
            aria-label={label}
            title={label}
            onClick={() => onToggleSide(side)}
          >
            <UiSidebar
              className={cn("size-4", side.location === "right" && "-scale-x-100")}
            />
          </button>
        );
      })}
      {items.length > 0 && (
        <DropdownMenu
          menuLabel="Workspace options"
          items={items}
          trigger={
            <button
              type="button"
              className={cn(TOP_RIGHT_BUTTON_CLASS, "aria-expanded:bg-accent")}
              aria-label="Workspace options"
              title="Workspace options"
            >
              <UiDotsVertical className="size-4" />
            </button>
          }
        />
      )}
    </div>
  );
}

const DEFAULT_LAYOUT: WorkspaceLayoutDefaults = {};

function useWorkspaceLayout({
  panes,
  value,
  defaultValue = DEFAULT_LAYOUT,
  onValueChange,
  storageKey,
}: Pick<WorkspaceProps, "panes" | "value" | "defaultValue" | "onValueChange" | "storageKey">) {
  if (value !== undefined && storageKey !== undefined) {
    throw new Error("Workspace cannot combine value with storageKey");
  }
  const [internal, setInternal] = useState(() =>
    storageKey
      ? readWorkspaceLayoutState(storageKey, panes, defaultValue)
      : createWorkspaceLayoutState(panes, defaultValue),
  );
  const seenPanes = useRef<{ locations: Set<WorkspacePaneLocation>; ids: Set<string> } | null>(null);
  const state = value ?? internal;

  useLayoutEffect(() => {
    if (seenPanes.current === null) {
      seenPanes.current = {
        locations: new Set(panes.map((pane) => pane.location)),
        ids: new Set(panes.map((pane) => pane.id)),
      };
      return;
    }
    const { locations, ids } = seenPanes.current;
    const addedLocations = new Set(
      panes
        .map((pane) => pane.location)
        .filter((location) => !locations.has(location)),
    );
    const addedPanes = panes.filter((pane) => !ids.has(pane.id));
    panes.forEach((pane) => {
      locations.add(pane.location);
      ids.add(pane.id);
    });
    if (
      value !== undefined ||
      (addedLocations.size === 0 && addedPanes.length === 0)
    )
      return;
    const defaults = createWorkspaceLayoutState(panes, defaultValue);
    const addedStackHeights = addedPanes.reduce<Record<string, number>>(
      (heights, pane) => {
        if (pane.height !== undefined) heights[pane.id] = pane.height;
        return heights;
      },
      {},
    );
    const addedPaneWidths = addedPanes.reduce<Record<string, number>>(
      (widths, pane) => {
        if (pane.width !== undefined) widths[pane.id] = pane.width;
        return widths;
      },
      {},
    );
    setInternal((current) => ({
      ...current,
      ...(addedLocations.has("left") ? { leftWidth: defaults.leftWidth } : {}),
      ...(addedLocations.has("right")
        ? { rightWidth: defaults.rightWidth }
        : {}),
      ...(addedLocations.has("bottom")
        ? { bottomHeight: defaults.bottomHeight }
        : {}),
      stackHeights: { ...current.stackHeights, ...addedStackHeights },
      paneWidths: { ...current.paneWidths, ...addedPaneWidths },
      collapsed: {
        ...current.collapsed,
        ...Object.fromEntries(
          addedPanes.map((pane) => [pane.id, pane.defaultCollapsed ?? false]),
        ),
      },
    }));
  }, [defaultValue, panes, value]);

  const update = useCallback<WorkspaceUpdate>(
    (change) => {
      const next = change(state);
      if (value === undefined) setInternal(next);
      onValueChange?.(next);
    },
    [onValueChange, state, value],
  );

  useEffect(() => {
    if (storageKey && value === undefined)
      writeWorkspaceLayoutState(storageKey, internal);
  }, [internal, storageKey, value]);

  return { state, update };
}

export function Workspace(props: WorkspaceProps) {
  const { panes, slots, collapsedSides, sideArrangement, maximizable = true, className } = props;
  validateWorkspacePanes(panes, sideArrangement);
  const { state, update } = useWorkspaceLayout(props);
  const [topRightReserve, setTopRightReserve] = useState(0);
  const [maximized, setMaximized] = useState(false);
  // The collapsed side shown over the center for now; the layout keeps it collapsed.
  const [opened, setOpened] = useState<WorkspaceSideLocation | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const { ref: bodyRef, height: workspaceHeight } = useElementSize();
  useEffect(() => {
    if (!maximized) return;
    const restoreOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented)
        setMaximized(false);
    };
    window.addEventListener("keydown", restoreOnEscape);
    return () => window.removeEventListener("keydown", restoreOnEscape);
  }, [maximized]);
  const groups = useMemo(
    () => ({
      left: panes.filter((pane) => pane.location === "left"),
      center: panes.find(
        (pane) => pane.location === "center",
      ) as WorkspacePaneSpec,
      right: panes.filter((pane) => pane.location === "right"),
      bottom: panes.find((pane) => pane.location === "bottom"),
    }),
    [panes],
  );

  const held = (location: WorkspaceSideLocation) =>
    maximized || (collapsedSides?.includes(location) ?? false);
  const overlay =
    opened && state.sideCollapsed[opened] && !held(opened) ? opened : null;
  const sideShown = (location: WorkspaceSideLocation) =>
    overlay === location || (!held(location) && !state.sideCollapsed[location]);
  const shown: WorkspaceLayoutState = {
    ...state,
    sideCollapsed: { left: !sideShown("left"), right: !sideShown("right") },
  };
  const rightDocked =
    groups.right.length > 0 && sideShown("right") && overlay !== "right";
  const setSideCollapsed = (location: WorkspaceSideLocation, collapsed: boolean) => {
    setOpened(null);
    update((current) => ({
      ...current,
      sideCollapsed: { ...current.sideCollapsed, [location]: collapsed },
    }));
  };
  useEscapeLayer(overlay !== null, () => {
    setOpened(null);
    rootRef.current
      ?.querySelector<HTMLElement>(`[data-workspace-toggle="${overlay}"]`)
      ?.focus();
  });
  // Portalled menus of the side's own reach here through React, but lie outside the body.
  const closeOverlayFrom = (event: ReactPointerEvent<HTMLElement>) => {
    const target = event.target as Element;
    if (
      overlay &&
      event.currentTarget.contains(target) &&
      !target.closest("aside[data-overlay], [data-slot=workspace-top-right]")
    )
      setOpened(null);
  };

  // The regions switch between stacked and side-by-side on the workspace's own
  // width (a container query), so a workspace embedded in a narrow column
  // stacks even on a wide screen. A container cannot query itself, hence the
  // outer box; caller classes size it.
  return (
    <div
      ref={rootRef}
      data-slot="workspace"
      data-maximized={maximized || undefined}
      className={cn(
        "@container/workspace h-full min-h-0 w-full",
        className,
        // Over the host's chrome (app shell header, sidebar, padding) until restored.
        maximized &&
          "fixed inset-0 z-50 h-dvh w-screen rounded-none border-0 bg-background",
      )}
      style={
        {
          "--workspace-top-right-reserve": `${topRightReserve}px`,
        } as CSSProperties
      }
    >
      <div
        ref={bodyRef}
        data-testid="workspace-body"
        onPointerDownCapture={closeOverlayFrom}
        className="relative grid h-full min-h-0 w-full grid-cols-1 content-start overflow-auto bg-background @3xl/workspace:grid-cols-[auto_minmax(0,1fr)_auto] @3xl/workspace:grid-rows-[minmax(0,1fr)_auto] @3xl/workspace:content-stretch @3xl/workspace:overflow-hidden">
        <WorkspaceTopRight
          sides={(["left", "right"] as const)
            .filter((location) => groups[location].length > 0 && !held(location))
            .map((location) => ({
              location,
              shown: sideShown(location),
              collapsed: state.sideCollapsed[location],
            }))}
          {...(slots ? { slots } : {})}
          onToggleSide={({ location, collapsed, shown }) =>
            collapsed
              ? setOpened(shown ? null : location)
              : setSideCollapsed(location, true)
          }
          onDockSide={(location) => setSideCollapsed(location, false)}
          maximizable={maximizable}
          maximized={maximized}
          onMaximizedChange={(next) => {
            setOpened(null);
            setMaximized(next);
          }}
          onReserve={setTopRightReserve}
        />
        <WorkspaceSideRegion
          location="left"
          panes={groups.left}
          arrangement={sideArrangement?.left ?? "stack"}
          overlay={overlay === "left"}
          state={shown}
          update={update}
        />
        <WorkspaceSingleRegion
          pane={groups.center}
          state={state}
          update={update}
          reserveTopRight={rightDocked ? "stacked" : "always"}
        />
        <WorkspaceSideRegion
          location="right"
          panes={groups.right}
          arrangement={sideArrangement?.right ?? "stack"}
          overlay={overlay === "right"}
          state={shown}
          update={update}
          reserveTopRight="wide"
        />
        {groups.bottom && (
          <WorkspaceSingleRegion
            pane={groups.bottom}
            state={state}
            update={update}
            workspaceHeight={workspaceHeight}
            hidden={maximized}
          />
        )}
      </div>
    </div>
  );
}
