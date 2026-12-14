import { useState, type ReactNode } from "react";
import { Button } from "../components/button";
import { CodeBlock } from "../data/CodeBlock";
import { Modal } from "../overlay/Modal";
import { useResourceClock } from "../hooks/use-resource-clock";
import { formatSessionDuration } from "./sessionHeaderModel";
import { SessionHeader, type SessionHeaderProps } from "./SessionHeader";
import {
  sqlTraceTime,
  type SqlServerEvent,
  type SqlTraceReport,
} from "./sqlTrace";

export function SqlServerTraceView({
  children,
  ...props
}: SessionHeaderProps & { children: ReactNode }) {
  const { session } = props;
  const [details, setDetails] = useState(false);
  const now = useResourceClock(!session.stoppedAt);
  const elapsed =
    (session.stoppedAt ? Date.parse(session.stoppedAt) : now) -
    Date.parse(session.startedAt);
  return (
    <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col gap-2">
      <SessionHeader
        {...props}
        compact
        className="px-3 py-2"
        title={
          <>
            {props.title ?? session.labels?.label ?? "SQL Server trace"}{" "}
            <span className="ml-2 text-xs font-normal tabular-nums text-muted-foreground">
              {session.eventCount.toLocaleString()} events ·{" "}
              {formatSessionDuration(Math.max(0, elapsed))}
            </span>
          </>
        }
        actions={
          <>
            {props.actions}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDetails(true)}
            >
              Details
            </Button>
          </>
        }
      />
      {children}
      <Modal
        open={details}
        onClose={() => setDetails(false)}
        size="xl"
        title="Capture details"
      >
        <div className="space-y-3 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt>Session</dt>
            <dd>{session.id}</dd>
            <dt>Profile</dt>
            <dd>{session.profile}</dd>
            <dt>Started</dt>
            <dd>{sqlTraceTime(session.startedAt)}</dd>
            {session.stoppedAt && (
              <>
                <dt>Stopped</dt>
                <dd>
                  {sqlTraceTime(session.stoppedAt)} {session.stopReason}
                </dd>
              </>
            )}
            <dt>Owner</dt>
            <dd>
              {session.owner.host} · PID {session.owner.pid} {session.principal}
            </dd>
            {[
              ...(session.restartOf ? [session.restartOf] : []),
              ...(session.restartedAs ?? []),
            ].map((id) => (
              <div key={id} className="col-span-2">
                <a className="underline" href={props.getSessionHref(id)}>
                  Related session {id}
                </a>
              </div>
            ))}
          </dl>
          {session.params && (
            <>
              <h3>Capture configuration</h3>
              <CodeBlock
                language="json"
                source={JSON.stringify(session.params, null, 2)}
                copyable
              />
            </>
          )}
          {session.metadata?.map((entry) => (
            <section key={entry.name}>
              <h3>{entry.label}</h3>
              <CodeBlock
                language={entry.language ?? "text"}
                source={entry.value}
                copyable
              />
            </section>
          ))}
        </div>
      </Modal>
    </section>
  );
}

const count = (n: number) => n.toLocaleString("en-US");
const ms = (ns: number) => count(ns / 1e6) + " ms";

export function SqlTraceSummary({ summary: s }: { summary: SqlTraceReport }) {
  const [show, setShow] = useState(false);
  const metrics = [
    ["Events", count(s.events)],
    ["Duration", ms(s.duration)],
    ["CPU", ms(s.cpu_time)],
    ["Reads", count(s.logical_reads)],
    ["Writes", count(s.writes)],
    ["Rows", count(s.row_count)],
  ];
  const charts: [string, number, number, string][] = [
    ["Average duration", s.avg_duration, s.max_duration, ms(s.avg_duration)],
    ["P95 duration", s.p95_duration, s.max_duration, ms(s.p95_duration)],
    ["Maximum duration", s.max_duration, s.max_duration, ms(s.max_duration)],
    [
      "Logical reads",
      s.logical_reads,
      Math.max(s.logical_reads, s.writes),
      count(s.logical_reads),
    ],
    [
      "Physical reads",
      s.physical_reads,
      Math.max(s.logical_reads, s.writes),
      count(s.physical_reads),
    ],
    ["Writes", s.writes, Math.max(s.logical_reads, s.writes), count(s.writes)],
  ];
  return (
    <div
      className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b px-2 pb-1 text-xs tabular-nums"
      data-testid="trace-summary-strip"
    >
      {metrics.map(([key, value]) => (
        <span key={key}>
          <span className="text-muted-foreground">{key}</span>{" "}
          <strong>{value}</strong>
        </span>
      ))}
      {!!s.errors && (
        <span className="text-destructive">{count(s.errors)} errors</span>
      )}
      {!!s.nested && <span>{count(s.nested)} nested</span>}
      {!!s.unresolved && <span>{count(s.unresolved)} unresolved</span>}
      <button
        type="button"
        className="rounded bg-amber-500/15 px-2 py-1 font-medium text-amber-700 dark:text-amber-300"
        onClick={() => setShow(true)}
      >
        Lost {count(s.lost ?? 0)}
      </button>
      <Button
        className="ml-auto"
        size="sm"
        variant="ghost"
        onClick={() => setShow(true)}
      >
        Metrics
      </Button>
      <Modal
        open={show}
        onClose={() => setShow(false)}
        title="Capture metrics"
        size="lg"
      >
        <div className="space-y-3 text-sm">
          <p>
            Totals cover the entire capture. Costs include nested statements
            once, under their parent.
          </p>
          <p>
            Window {ms(s.window)} · CPU {ms(s.cpu_time)} · Read{" "}
            {count(s.read_bytes)} bytes
          </p>
          {charts.map(([label, value, max, display]) => (
            <div
              key={label}
              className="grid grid-cols-[10rem_1fr_7rem] items-center gap-2"
            >
              <span>{label}</span>
              <meter
                className="w-full"
                min={0}
                max={Math.max(1, max)}
                value={value}
              />
              <span className="text-right tabular-nums">{display}</span>
            </div>
          ))}
          <p>
            SQL Server lost {count(s.lost ?? 0)} events before they could be
            read. Lost events are missing from these totals.
          </p>
          {!!s.unresolved && (
            <p>
              {count(s.unresolved)} prepared statements could not be matched to
              a type or table.
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}

export function SqlTraceEventDetail({ event: e }: { event: SqlServerEvent }) {
  const fields: [string, ReactNode][] = [
    ["Time", sqlTraceTime(e.timestamp)],
    ["Duration", ms(e.duration)],
    ["CPU time", ms(e.cpu_time)],
    ["Rows", count(e.row_count)],
    ["Logical reads", count(e.logical_reads)],
    ["Physical reads", count(e.physical_reads)],
    ["Writes", count(e.writes)],
    ["Database", e.database_name],
    ["Session ID", e.session_id],
    ["User", e.username],
    ["App", e.client_app_name],
    ["Host", e.client_hostname],
    ["Type", e.statement_type],
  ];
  if (e.object_type)
    fields.push(["Object", e.object_name], ["Object type", e.object_type]);
  const sql = e.statement || e.raw_statement;
  return (
    <div className="space-y-3">
      <dl className="grid gap-x-5 gap-y-1 text-xs sm:grid-cols-2">
        {fields.map(([label, value]) => (
          <div className="flex justify-between gap-2 border-b py-1" key={label}>
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-all text-right font-medium tabular-nums">
              {value === "" || value == null ? "—" : value}
            </dd>
          </div>
        ))}
      </dl>
      {e.error_message && (
        <p className="text-destructive">
          {e.error_number} {e.error_message}
        </p>
      )}
      {!!e.tables?.length && (
        <div className="flex flex-wrap gap-1">
          {e.tables.map((t, i) => (
            <span
              key={i}
              className="rounded bg-muted px-2 py-1 font-mono text-xs"
            >
              {t}
            </span>
          ))}
        </div>
      )}
      {sql && <CodeBlock language="sql" source={sql} copyable />}
      {e.raw_statement && e.raw_statement !== sql && (
        <details>
          <summary>Original statement</summary>
          <CodeBlock language="sql" source={e.raw_statement} copyable />
        </details>
      )}
      {e.additional_fields && Object.keys(e.additional_fields).length > 0 && (
        <>
          <h3>Additional fields</h3>
          <pre className="overflow-auto text-xs">
            {JSON.stringify(e.additional_fields, null, 2)}
          </pre>
        </>
      )}
    </div>
  );
}

export function SqlTraceActions({
  onEditor,
  onExplain,
}: {
  onEditor: () => void;
  onExplain: () => void;
}) {
  return (
    <div className="flex justify-end gap-2">
      <Button size="sm" variant="outline" onClick={onEditor}>
        Run in editor
      </Button>
      <Button size="sm" onClick={onExplain}>
        Execution plan
      </Button>
    </div>
  );
}
