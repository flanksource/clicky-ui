import { useEffect, useState } from "react";
import { Button } from "../components/button";
import { DataTable, type DataTableColumn } from "../data/DataTable";
import { subscribeEventSource, useEventSourceFactory, type EventSourceLike } from "../hooks/event-source";
import { DebugClient } from "./debugClient";
import { TimingBar } from "./TimingBar";

type Change = { id: string; at: string; kind: string; key: string; revision?: string; cursor: string; serverTiming?: string };
const kinds = ["added", "updated", "removed", "dropped", "touched"];
const columns: DataTableColumn<Change>[] = [
  { key: "at", label: "Time", kind: "timestamp" },
  { key: "kind", label: "Change", filterable: true },
  { key: "serverTiming", label: "Server timing · feed", minWidth: 240, render: (_, row) => <TimingBar header={row.serverTiming} feed /> },
  { key: "key", label: "Key", grow: true },
  { key: "revision", label: "Revision" },
  { key: "cursor", label: "Cursor" },
];
const limit = 500;

function subscribeToChanges(source: EventSourceLike, onChange: (item: Change) => void, onStatus: (status: string) => void) {
  const reset = () => {
    close();
    onStatus("Cursor expired");
  };
  const receive = (event: Event) => {
    if (!(event instanceof MessageEvent)) return;
    try {
      const row = JSON.parse(event.data);
      if (typeof row?.key !== "string" || typeof row.at !== "string" || row.kind !== event.type) {
        throw new Error("Invalid change");
      }
      // A dropped batch can expand to several keys at one cursor.
      const cursor = event.lastEventId;
      onChange({ ...row, cursor, id: JSON.stringify([cursor, row.key, row.kind]) });
    } catch {
      close();
      onStatus("Invalid changelog entry");
    }
  };
  const close = subscribeEventSource(source, [
    ...kinds.map((kind) => [kind, receive] as const),
    ["reset", reset],
    ["open", () => onStatus("Following")],
    ["error", () => onStatus(source.readyState === 2 ? "Disconnected" : "Reconnecting…")],
  ]);
  return close;
}

export function ChangeEvents({ resources }: { resources: string[] }) {
  const [selected, setSelected] = useState<string>();
  const resource = selected && resources.includes(selected) ? selected : resources[0];
  const [restart, setRestart] = useState(0);
  if (!resource) return <p>No change feeds are registered.</p>;
  return <ChangeFeed
    key={JSON.stringify([resource, restart])}
    resources={resources}
    resource={resource}
    onSelect={setSelected}
    onReconnect={() => setRestart((value) => value + 1)}
  />;
}

function ChangeFeed({ resources, resource, onSelect, onReconnect }: {
  resources: string[];
  resource: string;
  onSelect: (resource: string) => void;
  onReconnect: () => void;
}) {
  const [paused, setPaused] = useState<Change[] | null>(null);
  const [rows, setRows] = useState<Change[]>([]);
  const [status, setStatus] = useState("Connecting…");
  const factory = useEventSourceFactory();

  useEffect(() => {
    const source = factory(new DebugClient().root + "/events/" + encodeURIComponent(resource));
    return subscribeToChanges(source, (item) => {
      setRows((current) => (current.some((entry) => entry.id === item.id) ? current : [item, ...current.slice(0, limit - 1)]));
    }, setStatus);
  }, [factory, resource]);

  const visible = paused ?? rows;
  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-3 px-3 py-1 text-xs">
        <label className="flex items-center gap-2">
          Resource
          <select
            className="rounded border border-border bg-background p-1"
            value={resource}
            onChange={(event) => onSelect(event.target.value)}
          >
            {resources.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <span role="status" className="flex-1">
          {paused ? "Paused" : status} · Last {limit} changes
        </span>
        {status !== "Following" && status !== "Connecting…" && (
          <Button size="sm" variant="outline" onClick={onReconnect}>
            Reconnect
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={() => setPaused(paused ? null : rows)}>
          {paused ? "Resume" : "Pause"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            setRows([]);
            if (paused) setPaused([]);
          }}
        >
          Clear events
        </Button>
      </div>
      <DataTable<Change> virtualize={visible.length > 200} showGlobalFilter columns={columns} data={visible} emptyMessage="Waiting for changes…" />
    </>
  );
}
