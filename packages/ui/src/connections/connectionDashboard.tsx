import { useEffect, useId, useMemo, type ReactNode } from "react";
import { Button } from "../components/button";
import { Combobox } from "../components/Combobox";
import { Icon } from "../data/Icon";
import { UiLayers } from "../icons";
import { useRouter } from "../rpc/router";
import { ConnectionStorageStatus } from "./ConnectionStorageStatus";
import { connectionLayerDisplay } from "./connectionLayerDisplay";
import { connectionTypeLabel } from "./connectionTypes";
import { ConnectionTypeIcon } from "./iconProvider";
import { cn } from "../lib/utils";
import {
  groupConnectionDashboardLanes,
  type ConnectionDashboardItem,
  type ConnectionLinkRenderer,
  type ConnectionActionsRenderer,
} from "./connectionDashboardModel";
import { useConnectionDashboard } from "./connectionDashboardQuery";
import {
  ConnectionDashboardRow,
  ConnectionHealthLegend,
} from "./connectionDashboardRow";
import {
  summarizeLaneHealth,
  useConnectionHealth,
  type ConnectionHealthMap,
} from "./connectionHealth";

export type ConnectionDashboardSurfaceProps = {
  renderConnectionActions?: ConnectionActionsRenderer;
  /** Where the commons-db connections service is mounted, e.g. `/api/v1`. */
  apiBase: string;
  /** A list request whose connection type filters the dashboard carries over. */
  requestUrl?: string;
  renderConnectionLink: ConnectionLinkRenderer;
  /** Replaces the default message when the service reports no connections. */
  emptyState?: ReactNode;
  /**
   * `dashboard` (the default) is the storage-layer filter, the fleet's health toolbar and its
   * namespace lanes. `list` groups the connections by type, each under its icon and label, with
   * none of those.
   */
  layout?: "dashboard" | "list";
  /** Each type's label, from the schema's `x-enum-labels`: the list layout's headings. */
  typeLabels?: Record<string, string>;
  /** The dashboard layout's own actions, at the end of the storage-layer filter's line. */
  toolbarActions?: ReactNode;
};

/**
 * ConnectionDashboardSurface lists the connection fleet from the database only.
 * Health checks dial real backends, so they are opt-in: nothing is probed until
 * the operator clicks a row's dot, a lane's Check button, or Check all.
 */
export function ConnectionDashboardSurface(
  props: ConnectionDashboardSurfaceProps,
) {
  const router = useRouter();
  const dashboard = useConnectionDashboard({
    apiBase: props.apiBase,
    ...(props.requestUrl ? { requestUrl: props.requestUrl } : {}),
  });
  const location = new URL(
    typeof window === "undefined" ? "http://localhost/" : window.location.href,
  );
  const layer = location.searchParams.get("connection-layer") ?? "";
  const layers = [
    ...new Set([
      ...(dashboard.data?.connections
        .map((item) => item.layer)
        .filter((value): value is string => Boolean(value)) ?? []),
      ...(layer ? [layer] : []),
    ]),
  ];
  if (props.layout === "list") return <ConnectionDashboardContent {...props} layer="" />;
  return (
    <div className="space-y-3">
      <div role="toolbar" aria-label="Connections" className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          Storage layer
          <Combobox
            ariaLabel="Storage layer"
            className="w-48"
            value={layer}
            allowCustomValue={false}
            placeholder="All layers"
            options={[
              {
                value: "",
                label: "All layers",
                icon: <Icon icon={UiLayers} className="size-4" />,
              },
              ...layers.map((value) => {
                const display = connectionLayerDisplay.get(value);
                return {
                  value,
                  label: display?.label ?? value,
                  ...(display
                    ? { icon: <Icon icon={display.icon} className="size-4" /> }
                    : {}),
                };
              }),
            ]}
            onChange={(value) => {
              if (value) location.searchParams.set("connection-layer", value);
              else location.searchParams.delete("connection-layer");
              router.navigate(
                location.pathname + location.search + location.hash,
                { replace: true },
              );
            }}
          />
        </div>
        <ConnectionStorageStatus apiBase={props.apiBase} />
        {props.toolbarActions ? <div className="ml-auto">{props.toolbarActions}</div> : null}
      </div>
      <ConnectionDashboardContent {...props} layer={layer} />
    </div>
  );
}

function ConnectionDashboardContent({
  renderConnectionActions,
  apiBase,
  requestUrl,
  renderConnectionLink,
  emptyState,
  layout,
  typeLabels,
  layer,
}: ConnectionDashboardSurfaceProps & { layer: string }) {
  const dashboard = useConnectionDashboard({
    apiBase,
    ...(requestUrl ? { requestUrl } : {}),
  });

  const { health, pending, error, seed, check } = useConnectionHealth(apiBase);
  const connections = useLayerConnections(dashboard.data?.connections, layer, seed);

  if (
    dashboard.isLoading ||
    dashboard.isError ||
    !connections ||
    connections.length === 0
  ) {
    return (
      <ConnectionDashboardStatus
        dashboard={dashboard}
        connections={connections}
        emptyState={emptyState}
      />
    );
  }

  if (layout === "list") {
    return (
      <ConnectionTypeGroups
        connections={connections}
        {...(typeLabels ? { typeLabels } : {})}
        health={health}
        pending={pending}
        onCheck={check}
        renderConnectionLink={renderConnectionLink}
        {...(renderConnectionActions ? { renderConnectionActions } : {})}
      />
    );
  }

  const checked = connections.filter(
    (connection) =>
      health[connection.id] && health[connection.id]?.state !== "unknown",
  ).length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void dashboard.refetch()}
        >
          Refresh
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending.size > 0}
          onClick={() =>
            check(
              connections.map((connection) => connection.id),
              { force: checked === connections.length },
            )
          }
        >
          {pending.size > 0 ? "Checking…" : "Check all health"}
        </Button>
        <span className="text-xs text-muted-foreground">
          {checked}/{connections.length} checked
        </span>
        {error ? (
          <span className="text-xs text-destructive" title={error.message}>
            {error.message}
          </span>
        ) : null}
      </div>
      <ConnectionDashboardLanes
        connections={connections}
        health={health}
        pending={pending}
        onCheck={check}
        renderConnectionLink={renderConnectionLink}
        {...(renderConnectionActions ? { renderConnectionActions } : {})}
      />
    </div>
  );
}

/** The list layout: a section per connection type, its connections one bordered list. */
function ConnectionTypeGroups({
  renderConnectionActions,
  connections,
  typeLabels,
  health,
  pending,
  onCheck,
  renderConnectionLink,
}: {
  connections: ConnectionDashboardItem[];
  typeLabels?: Record<string, string>;
  health: ConnectionHealthMap;
  pending: Set<string>;
  onCheck: (ids: string[], options?: { force?: boolean }) => void;
  renderConnectionLink: ConnectionLinkRenderer;
  renderConnectionActions?: ConnectionActionsRenderer;
}) {
  const id = useId();
  const types = [...new Set(connections.map((connection) => connection.type))];
  return (
    <div className="flex flex-col gap-6">
      {types.map((type) => (
        <section key={type} className="flex flex-col gap-3" aria-labelledby={`${id}-${type}`}>
          <div className="flex items-center gap-2">
            <ConnectionTypeIcon type={type} icon={connections.find((connection) => connection.type === type && connection.icon)?.icon} className="size-4" />
            <h3 id={`${id}-${type}`} className="text-base font-semibold">
              {connectionTypeLabel(type, typeLabels)}
            </h3>
          </div>
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            {connections
              .filter((connection) => connection.type === type)
              .map((connection) => (
                <ConnectionDashboardRow
                  key={connection.id}
                  connection={connection}
                  health={health[connection.id]}
                  pending={pending.has(connection.id)}
                  onCheck={onCheck}
                  renderConnectionLink={renderConnectionLink}
                  {...(renderConnectionActions ? { renderConnectionActions } : {})}
                />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function useLayerConnections(
  all: ConnectionDashboardItem[] | undefined,
  layer: string,
  seed: (connections: ConnectionDashboardItem[]) => void,
) {
  const connections = useMemo(
    () => all?.filter((item) => !layer || item.layer === layer),
    [all, layer],
  );
  useEffect(() => {
    if (connections) seed(connections);
  }, [connections, seed]);
  return connections;
}

function ConnectionDashboardStatus({
  dashboard,
  connections,
  emptyState,
}: {
  dashboard: ReturnType<typeof useConnectionDashboard>;
  connections: ConnectionDashboardItem[] | undefined;
  emptyState: ReactNode;
}) {
  if (dashboard.isLoading) {
    return (
      <div className="rounded-lg border bg-card p-6 text-sm text-muted-foreground">
        Loading connections…
      </div>
    );
  }
  if (dashboard.isError) {
    return (
      <div className="flex items-center justify-between gap-4 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
        <span>
          {dashboard.error instanceof Error
            ? dashboard.error.message
            : "Unable to load connections"}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void dashboard.refetch()}
        >
          Retry
        </Button>
      </div>
    );
  }
  if (!connections) {
    return (
      <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
        Connection dashboard returned no data.
      </div>
    );
  }
  if (emptyState !== undefined) return <>{emptyState}</>;
  return (
    <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
      No connections match the current filters.
    </div>
  );
}

export function ConnectionDashboardLanes({
  renderConnectionActions,
  connections,
  health = {},
  pending = new Set<string>(),
  onCheck = () => {},
  renderConnectionLink,
}: {
  connections: ConnectionDashboardItem[];
  health?: ConnectionHealthMap;
  pending?: Set<string>;
  onCheck?: (ids: string[], options?: { force?: boolean }) => void;
  renderConnectionLink: ConnectionLinkRenderer;
  renderConnectionActions?: ConnectionActionsRenderer;
}) {
  return (
    <div className="space-y-4">
      {groupConnectionDashboardLanes(connections).map((lane) => {
        const summary = summarizeLaneHealth(lane.connections, health);
        const unnamespaced = lane.namespace === "";
        return (
          <section
            key={lane.namespace || "__none__"}
            className={cn(
              "overflow-hidden rounded-lg border",
              unnamespaced ? "border-dashed border-border" : "border-border",
            )}
          >
            <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-muted/40 px-3 py-2">
              <h2
                className={cn(
                  "text-sm font-semibold",
                  unnamespaced && "italic text-muted-foreground",
                )}
              >
                {unnamespaced ? "No namespace" : lane.namespace}
              </h2>
              <span className="rounded bg-background px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                {lane.connections.length}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-6 px-2 text-[11px]"
                onClick={() =>
                  onCheck(
                    lane.connections.map((connection) => connection.id),
                    { force: summary.checked === lane.connections.length },
                  )
                }
              >
                Check
              </Button>
              {summary.failing > 0 ? (
                <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[11px] text-rose-700 ring-1 ring-inset ring-rose-300/60 dark:bg-rose-400/10 dark:text-rose-300 dark:ring-rose-400/25">
                  {summary.failing} failing
                </span>
              ) : null}
              <span className="text-[11px] text-muted-foreground">
                {summary.checked}/{lane.connections.length} checked
              </span>
              {summary.unused > 0 ? (
                <span className="text-[11px] text-muted-foreground">
                  {summary.unused} unused
                </span>
              ) : null}
              {unnamespaced ? (
                <span className="text-xs text-muted-foreground">
                  `namespace` is optional on the model, so these are unplaceable
                  rather than global.
                </span>
              ) : null}
            </header>
            <div className="divide-y divide-border">
              {lane.connections.map((connection) => (
                <ConnectionDashboardRow
                  key={connection.id}
                  connection={connection}
                  health={health[connection.id]}
                  pending={pending.has(connection.id)}
                  onCheck={onCheck}
                  renderConnectionLink={renderConnectionLink}
                  {...(renderConnectionActions
                    ? { renderConnectionActions }
                    : {})}
                />
              ))}
            </div>
          </section>
        );
      })}
      <ConnectionHealthLegend />
    </div>
  );
}
