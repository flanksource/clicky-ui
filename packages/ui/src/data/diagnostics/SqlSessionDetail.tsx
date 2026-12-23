import { useEffect, useMemo, useRef, useState } from "react";
import { CopyButton } from "../../components/CopyButton";
import { Switch } from "../../components/Switch";
import { ModalHeaderActions } from "../../overlay/Modal";
import { InlineError } from "../../rpc/InlineError";
import { CodeBlock } from "../CodeBlock";
import { Section, SessionGraphs, UndoSection } from "./SqlSessionGraphs";
import {
  assertSqlSessionDetail,
  clock,
  sessionDetailText,
  sessionPropertyRows,
  sessionStateRows,
  trackingRates,
  type SqlSessionDetailData,
  type SqlSessionProcess,
} from "./sql-session";

export type SqlSessionDetailProps = {
  /** The listing row the dialog was opened from. */
  process: SqlSessionProcess;
  /** Reads one sampling of the session; called every `pollMs` while Live is on. */
  loadDetail: () => Promise<SqlSessionDetailData>;
  /** Live poll interval, in milliseconds. */
  pollMs?: number;
  /** Samples kept for trends and rates; older ones are dropped. */
  maxSamples?: number;
};

const COPYABLE_ROWS = new Set(["Login", "Database"]);

/** A copy button revealed by hovering the enclosing `group/copy` element, by focus, or always on touch. */
function HoverCopyButton({ value, label }: { value: string; label: string }) {
  return (
    <CopyButton
      value={value}
      label={label}
      className="-my-1 shrink-0 opacity-0 transition-opacity group-hover/copy:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
    />
  );
}

function DetailRows({ rows }: { rows: [label: string, value: string][] }) {
  return (
    <dl className="divide-y divide-border/50">
      {rows.map(([label, value]) => (
        <div key={label} className="group/copy grid grid-cols-[8rem_1fr] items-center gap-2 py-1 text-sm">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="flex min-w-0 items-center gap-1 font-mono">
            <span className="min-w-0 break-words">{value || "—"}</span>
            {value && COPYABLE_ROWS.has(label) && <HoverCopyButton value={value} label={`Copy ${label}`} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function SessionIdentity({ process }: { process: SqlSessionProcess }) {
  return (
    <div className="group/copy flex items-center gap-2 font-mono">
      <span className="rounded bg-primary/10 px-1.5 py-0.5 text-sm font-bold text-primary">{process.sessionId}</span>
      <span className="text-base font-semibold">{[process.login, process.host].filter(Boolean).join("@") || "—"}</span>
      {process.blockedBy > 0 && <span className="text-xs font-bold text-red-600">blocked by {process.blockedBy}</span>}
      <HoverCopyButton value={String(process.sessionId)} label="Copy session ID" />
    </div>
  );
}

function useTracking({ loadDetail, pollMs, maxSamples }: Required<Pick<SqlSessionDetailProps, "loadDetail" | "pollMs" | "maxSamples">>) {
  const [tracking, setTracking] = useState(false);
  const [samples, setSamples] = useState<SqlSessionDetailData[]>([]);
  const [failure, setFailure] = useState<{ error: unknown } | null>(null);
  const load = useRef(loadDetail);
  useEffect(() => {
    load.current = loadDetail;
  });

  useEffect(() => {
    if (!tracking) return;
    let active = true;
    let inFlight = false;
    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const detail = await load.current();
        assertSqlSessionDetail(detail);
        if (!active) return;
        setFailure(null);
        setSamples((previous) => [...previous, detail].slice(-maxSamples));
      } catch (error) {
        if (active) setFailure({ error });
      } finally {
        inFlight = false;
      }
    };
    void tick();
    const timer = setInterval(() => void tick(), pollMs);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [tracking, pollMs, maxSamples]);

  const setTracked = (next: boolean) => {
    setTracking(next);
    if (!next) {
      setSamples([]);
      setFailure(null);
    }
  };
  return { tracking, setTracked, samples, failure };
}

/**
 * The body of a SQL Server session dialog: its properties and state side by side, then the SQL.
 * A Live switch in the dialog header polls `loadDetail` while on: state follows the samples, and
 * graphs of tempdb, transaction log, CPU and reads appear, with undo progress during a rollback.
 * Props-only: the host owns fetching, the dialog frame and the process list.
 */
export function SqlSessionDetail({ process, loadDetail, pollMs = 5000, maxSamples = 120 }: SqlSessionDetailProps) {
  if (!(pollMs > 0)) throw new Error(`SqlSessionDetail: pollMs must be positive, got ${pollMs}`);
  if (!Number.isInteger(maxSamples) || maxSamples < 1) throw new Error(`SqlSessionDetail: maxSamples must be a positive integer, got ${maxSamples}`);
  const { tracking, setTracked, samples, failure } = useTracking({ loadDetail, pollMs, maxSamples });
  const rates = useMemo(() => trackingRates(samples), [samples]);
  const latest = samples[samples.length - 1];

  return (
    <div className="space-y-3">
      <ModalHeaderActions>
        <Switch checked={tracking} onChange={setTracked} label="Live" />
        <CopyButton value={() => sessionDetailText(process, latest, rates)} label="Copy all details and SQL" />
      </ModalHeaderActions>
      <SessionIdentity process={process} />
      {failure && <InlineError title="Could not load session details" error={failure.error} />}
      {latest?.rollback && <UndoSection latest={latest} rates={rates} />}
      <div className="grid gap-3 md:grid-cols-2">
        <Section title="Properties">
          <DetailRows rows={sessionPropertyRows(process)} />
        </Section>
        <Section title="State" summary={latest && `at ${clock(latest.serverTime)}`}>
          <DetailRows rows={sessionStateRows(process, latest?.sample)} />
        </Section>
      </div>
      {latest && <SessionGraphs samples={samples} rates={rates} />}
      {tracking && !failure && !latest && <div className="text-xs text-muted-foreground">Loading…</div>}
      {process.sql && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-muted-foreground">
            SQL
            <CopyButton value={process.sql} label="Copy SQL" />
          </div>
          <CodeBlock language="sql" source={process.sql} className="max-h-96 overflow-auto" />
        </div>
      )}
    </div>
  );
}
