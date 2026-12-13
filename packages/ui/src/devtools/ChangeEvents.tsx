import { useEffect, useState } from "react";
import { Button } from "../components/button";
import { DataTable, type DataTableColumn } from "../data/DataTable";
import { useEventSourceFactory } from "../hooks/event-source";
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

export function ChangeEvents({ resources }: { resources: string[] }) {
  const [selected, setSelected] = useState(resources[0]);
  const resource = selected && resources.includes(selected) ? selected : resources[0];
  const [paused, setPaused] = useState<Change[] | null>(null);
  const [rows, setRows] = useState<Change[]>([]);
  const [status, setStatus] = useState("Connecting…");
  const [restart, setRestart] = useState(0);
  const factory = useEventSourceFactory();

  useEffect(() => {
    if (!resource) return;
    setStatus("Connecting…");
    setRows([]);
    setPaused(null);
    const source = factory(new DebugClient().root + "/events/" + encodeURIComponent(resource));
    const stop = (message: string) => {
      source.close();
      setStatus(message);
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
        const id = JSON.stringify([cursor, row.key, row.kind]);
        const item = { ...row, cursor, id };
        setRows((current) => (current.some((entry) => entry.id === id) ? current : [item, ...current.slice(0, limit - 1)]));
      } catch {
        stop("Invalid changelog entry");
      }
    };
    const reset = () => stop("Cursor expired");
    for (const kind of kinds) source.addEventListener(kind, receive);
    source.addEventListener("reset", reset);
    source.onopen = () => setStatus("Following");
    source.onerror = () => setStatus(source.readyState === 2 ? "Disconnected" : "Reconnecting…");
    return () => {
      for (const kind of kinds) source.removeEventListener(kind, receive);
      source.removeEventListener("reset", reset);
      source.onopen = source.onerror = null;
      source.close();
    };
  }, [factory, resource, restart]);

  return (
    <>
      <div className="flex flex-wrap items-center gap-3 px-3 py-1 text-xs">
        <label className="flex items-center gap-2">
          Resource
          <select
            className="rounded border border-border bg-background p-1"
            value={resource}
            onChange={(event) => setSelected(event.target.value)}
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
          <Button size="sm" variant="outline" onClick={() => setRestart((value) => value + 1)}>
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
      <DataTable<Change> showGlobalFilter columns={columns} data={paused ?? rows} emptyMessage="Waiting for changes…" />
    </>
  );
}
