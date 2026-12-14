import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "../components/button";
import { DataTable } from "../data/DataTable";
import { CacheTable, type CacheContentsOptions, type CacheResource } from "./CacheTable";
import { JsonView } from "../data/JsonView";
import { Tabs } from "../layout/Tabs";
import { registerDebugConsole, setDebugCaptureLevel, setDebugConsoleOpen } from "../data/debugConsoleSignal";
import { clearDebugRuntimes } from "../data/debugRuntime";
import { RuntimesTab } from "./tabs/RuntimesTab";
import { DebugClient } from "./debugClient";
import { debugStore } from "./debugStore";
import { readDockState } from "./dockState";
import { useDebugStream } from "./useDebugStream";
import type { ExecutionSummary } from "./types";
import { ChangeEvents } from "./ChangeEvents";
import { TimingBar } from "./TimingBar";

const client = new DebugClient();

export function EntityConsole() {
  const [open, setOpen] = useState(() => readDockState().open);
  const [tab, setTab] = useState("operations");
  const [error, setError] = useState("");
  const state = useDebugStream({ enabled: open, client });

  useEffect(
    () =>
      registerDebugConsole((request) => {
        setOpen((current) => (request.toggle ? !current : true));
        if (request.tab) setTab(["inspection", "cache", "events", "runtimes"].includes(request.tab) ? request.tab : "operations");
      }),
    [],
  );

  useEffect(() => {
    setDebugConsoleOpen(open);
    setDebugCaptureLevel(open ? "debug" : "off");
    return () => {
      setDebugConsoleOpen(false);
      setDebugCaptureLevel("off");
    };
  }, [open]);

  async function clear() {
    try {
      await client.clear();
      debugStore.clear();
      clearDebugRuntimes();
      setError("");
    } catch (cause) {
      setError(String(cause));
    }
  }

  if (!open) return null;
  return (
    <section
      aria-label="Clicky debug console"
      className="flex h-[clamp(16rem,40vh,50vh)] max-h-[55vh] shrink-0 flex-col border-t border-border bg-background"
    >
      <div className="flex items-center gap-3 border-b px-3">
        <Tabs
          className="flex-1"
          value={tab}
          onChange={setTab}
          tabs={[
            {
              id: "operations",
              label: "Operations",
              count: state.records.length,
            },
            { id: "inspection", label: "Inspection" },
            { id: "cache", label: "Cache" },
            { id: "events", label: "Events" },
            { id: "runtimes", label: "Runtimes" },
          ]}
        />
        <span className="text-xs text-muted-foreground" role="status">
          {state.connected ? "Live" : state.streamError || "Connecting…"}
        </span>
        <Button size="sm" variant="ghost" onClick={clear}>
          Clear captures
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
          Close
        </Button>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {tab === "operations" && <Operations records={state.records} />}
        {tab === "inspection" && <Inspection />}
        {tab === "cache" && <CacheView />}
        {tab === "events" && <Events />}
        {tab === "runtimes" && <RuntimesTab />}
      </div>
    </section>
  );
}

function Events() {
  const { data, error } = useSnapshot<string[]>(client.root + "/events");
  if (error) return <p role="alert">{error.message}</p>;
  if (!data) return <p role="status">Loading change feeds…</p>;
  return <ChangeEvents resources={data} />;
}

function Operations({ records }: { records: ExecutionSummary[] }) {
  return (
    <DataTable
      showGlobalFilter
      data={records
        .slice()
        .reverse()
        .map((record) => ({
          id: record.id,
          time: record.startedAt,
          method: record.source.method,
          entity: record.operations?.[0]?.provider,
          operation: record.operations?.map((op) => op.query).join(", "),
          rows: record.rows,
          duration: record.durationMs,
          serverTiming: record.serverTiming,
          status: record.status,
          details: record.operations,
        }))}
      columns={[
        { key: "time", label: "Time", kind: "timestamp" },
        { key: "method", label: "Method", filterable: true },
        { key: "entity", label: "Entity", filterable: true },
        { key: "operation", label: "Operation", grow: true },
        { key: "rows", label: "Rows", align: "right" },
        {
          key: "duration",
          label: "Server timing",
          minWidth: 240,
          render: (_, row) => <TimingBar header={row.serverTiming} elapsed={row.duration} />,
        },
        { key: "status", label: "HTTP", align: "right" },
      ]}
      renderExpandedRow={(row) => <JsonView data={row.details} />}
      emptyMessage="Open an entity or run an action to capture it here."
    />
  );
}

function useSnapshot<T>(url: string, enabled = true) {
  return useQuery<T>({
    enabled,
    queryKey: ["clicky-devtools", url],
    staleTime: 0,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      const response = await fetch(url, { signal });
      if (!response.ok) throw new Error((await response.text()) || response.statusText);
      return response.json();
    },
  });
}

type Entity = {
  name: string;
  parent?: string;
  is_admin?: boolean;
  operations?: { verb: string }[];
  actions?: { name: string }[];
  bulk_actions?: { name: string }[];
};

function Inspection() {
  const { data, error } = useSnapshot<Entity[]>("/api/entities");
  if (error) return <p role="alert">{error.message}</p>;
  if (!data) return <p role="status">Loading entities…</p>;
  return (
    <DataTable
      showGlobalFilter
      data={data.map((entity) => ({
        id: JSON.stringify([entity.parent, entity.name, entity.is_admin]),
        entity,
        name: entity.name,
        parent: entity.parent,
        access: entity.is_admin ? "Admin" : "Standard",
        verbs: entity.operations?.map((op) => op.verb).join(", "),
        actions: entity.actions?.map((op) => op.name).join(", "),
        bulk: entity.bulk_actions?.map((op) => op.name).join(", "),
      }))}
      columns={[
        { key: "name", label: "Entity" },
        { key: "parent", label: "Parent" },
        { key: "access", label: "Access" },
        { key: "verbs", label: "Operations" },
        { key: "actions", label: "Actions" },
        { key: "bulk", label: "Bulk actions" },
      ]}
      renderExpandedRow={(row) => <JsonView data={row.entity} />}
      emptyMessage="No registered entities"
    />
  );
}

export function CacheView({ enabled = true, contentsBase }: CacheContentsOptions & { enabled?: boolean }) {
  const { data, error, refetch, isFetching } = useSnapshot<CacheResource[]>(client.root + "/cache", enabled);
  return (
    <>
      {error && <p role="alert">{error.message}</p>}
      <CacheTable resources={data} refreshing={isFetching} refresh={() => void refetch()} contentsBase={contentsBase} />
    </>
  );
}
