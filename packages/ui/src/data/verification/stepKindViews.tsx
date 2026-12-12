// Detail sections for a typed fixture step (see stepKind.ts): the wait
// timeline, retry attempts, exported variables, outputs and a background
// watcher's events. Rendered inside FixtureDetail; split out so adapterViews.tsx
// stays focused on the command/CEL body.

import { useState, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Button } from "../../components/button";
import { SegmentedControl, type SegmentedOption } from "../../components/SegmentedControl";
import { Badge, type BadgeSize, type BadgeTone } from "../Badge";
import { ProgressBar } from "../ProgressBar";
import { UiDatabase, UiHourglass, UiWarningTriangle } from "../../icons";
import { formatBytes, formatShort } from "../../lib/format";
import { MetricTile } from "../diagnostics/MetricTile";
import { Sparkline } from "../charts/Sparkline";
import type { GaugeTone } from "../Gauge";
import { CodeBlock } from "../CodeBlock";
import { JsonView } from "../JsonView";
import { ErrorDetails } from "../diagnostics/ErrorDetails";
import { JsonSchemaForm } from "../../components/JsonSchemaForm";
import type { StepSourceResult } from "./stepSource";
import { StepFilesView } from "./StepFilesView";
import { formatTestDuration, useSelectDetailTab, type BriefFact, type Test } from "../test-runner";
import {
  clockTime,
  stepFormState,
  formatDelay,
  formatExportValue,
  isPdfFile,
  policySummary,
  waitDecidedBy,
  type ExecutionHeader,
  type StepDetail,
  type StepForm,
  type StepFormState,
  type StepExport,
  type StepFile,
  type StepQuery,
  type StepQueryBatch,
  type StepQueryConnection,
  type StepQuerySample,
  type StepQuerySession,
  type WaitCondition,
  type WaitDetail,
  type WaitOutcome,
  type WatcherEvent,
} from "./stepKind";

const ALERT_ROW = "border-red-500/60 bg-red-500/10 text-red-700 dark:text-red-400";

function Section({ name, title, aside, children }: { name: string; title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="min-w-0 space-y-1.5" data-step-section={name}>
      <div className="flex items-center gap-2">
        <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{title}</div>
        {aside}
      </div>
      {children}
    </section>
  );
}

// ── Form ────────────────────────────────────────────────────────────────────

const FORM_BADGE: Record<StepFormState, { label: string; tone: BadgeTone }> = {
  answered: { label: "Answered", tone: "success" },
  rejected: { label: "Rejected", tone: "warning" },
  supplied: { label: "Supplied", tone: "info" },
  unanswered: { label: "Not answered", tone: "danger" },
};

const ignoreChange = () => {};

function StepFormBadge({ state, size }: { state: StepFormState; size?: BadgeSize }) {
  const { label, tone } = FORM_BADGE[state];
  return <Badge tone={tone} clickToCopy={false} {...(size ? { size } : {})}>{label}</Badge>;
}

/**
 * The tree row's step badge: "Awaiting answer" while the step waits on its
 * form, then how the form was answered. Null for any other node.
 */
export function StepRowBadge({ node }: { node: Test }) {
  if (node.waiting) {
    return (
      <span className="flex shrink-0 items-center" data-step-badge="">
        <Badge tone="warning" size="xs" icon={UiHourglass} clickToCopy={false}>Awaiting answer</Badge>
      </span>
    );
  }
  const state = stepFormState(node);
  if (!state) return null;
  return (
    <span className="flex shrink-0 items-center" data-step-badge="">
      <StepFormBadge state={state} size="xs" />
    </span>
  );
}

/** The form a `form` step (or `params:`) showed, read-only through the same JsonSchemaForm the prompt dialog used. */
export function StepFormSection({ form }: { form: StepForm }) {
  const by = [form.answeredBy && `by ${form.answeredBy}`, form.answeredAt && `at ${clockTime(form.answeredAt)}`].filter(Boolean).join(" ");
  return (
    <Section name="form" title="Form" aside={<StepFormBadge state={form.state} />}>
      <div className="text-sm font-medium">{form.title}</div>
      {form.description ? <div className="text-xs text-muted-foreground">{form.description}</div> : null}
      {by ? <div className="text-[11px] text-muted-foreground">{by}</div> : null}
      <JsonSchemaForm schema={form.schema} value={form.values} onChange={ignoreChange} readOnly />
    </Section>
  );
}

/** The host's answerable form for a step waiting on a person, headed like the answered form it becomes. */
export function StepPendingFormSection({ children }: { children: ReactNode }) {
  return (
    <Section
      name="pending-form"
      title="Form"
      aside={<Badge tone="warning" size="xs" icon={UiHourglass} clickToCopy={false}>Awaiting answer</Badge>}
    >
      {children}
    </Section>
  );
}

// ── Query ───────────────────────────────────────────────────────────────────

type QueryView = "template" | "sql";

function ValueTable({ name, keyLabel, rows }: { name: string; keyLabel: string; rows: [string, unknown][] }) {
  return (
    <table className="w-full table-fixed border-collapse text-left text-[11px]" {...{ [`data-query-${name}`]: "" }}>
      <thead className="text-muted-foreground">
        <tr className="border-b border-border">
          <th className="w-[28%] py-1 pr-2 font-medium">{keyLabel}</th>
          <th className="py-1 font-medium">Value</th>
        </tr>
      </thead>
      <tbody className="font-mono">
        {rows.map(([key, value]) => (
          <tr key={key} className="border-b border-border/60 align-top last:border-0">
            <td className="break-words py-1 pr-2">{key}</td>
            <td className="break-all py-1">{formatExportValue(value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * A query step's query: the template as authored and the statement commons-db
 * issued, behind a compact Template / SQL switch, then the params by name and
 * the values bound to the statement's placeholders.
 */
export function StepQuerySection({ query }: { query: StepQuery }) {
  return (
    <Section name="query" title="Query">
      <QueryOrigin query={query} />
      <QueryCode query={query} />
      <QueryBindings params={query.params} args={query.arguments} />
      <QueryRuntime query={query} />
    </Section>
  );
}

function QueryOrigin({ query }: { query: StepQuery }) {
  return (
    <>
      {(query.connection || query.session) && <QueryConnection connection={query.connection} session={query.session} />}
      {query.queryFile ? <div className="break-all font-mono text-[11px] text-muted-foreground" title={query.queryFile}>{query.queryFile}</div> : null}
    </>
  );
}

function queryViewOptions(hasSql: boolean): SegmentedOption<QueryView>[] {
  return [
    { id: "template", label: "Template", title: "The query as authored, with its params references" },
    hasSql
      ? { id: "sql", label: "SQL", title: "The statement issued, params bound to driver placeholders" }
      : { id: "sql", label: "SQL", title: "No issued statement was recorded", disabled: true },
  ];
}

function QueryCode({ query }: { query: StepQuery }) {
  const [view, setView] = useState<QueryView>("template");
  const options = queryViewOptions(Boolean(query.sql));
  return (
    <div className="min-w-0" data-query-code={view}>
      <CodeBlock
        language="sql"
        source={view === "sql" && query.sql ? query.sql : query.template}
        copyable
        toolbar={<SegmentedControl size="sm" value={view} options={options} onChange={setView} aria-label="Query view" />}
      />
    </div>
  );
}

function QueryBindings({ params, args }: { params: StepQuery["params"]; args: StepQuery["arguments"] }) {
  const paramRows = Object.entries(params ?? {});
  const argRows = (args ?? []).map((value, i): [string, unknown] => [String(i + 1), value]);
  return (
    <>
      {paramRows.length > 0 && <ValueTable name="params" keyLabel="Param" rows={paramRows} />}
      {argRows.length > 0 && <ValueTable name="arguments" keyLabel="Argument" rows={argRows} />}
    </>
  );
}

function QueryRuntime({ query }: { query: StepQuery }) {
  const { batches } = query;
  return (
    <>
      {batches && batches.length > 0 && <QueryBatches batches={batches} />}
      {(query.diagnose || query.diagnoseError) && (
        <QueryDiagnose samples={query.diagnose ?? []} dropped={query.diagnoseDropped} error={query.diagnoseError} engine={query.session?.engine} />
      )}
    </>
  );
}

const OPENSEARCH_QUERY_PREFIX = "commons-db-query-";
const OPENSEARCH_ID_LENGTH = 8;

/** `spid 57` (SQL Server), `pid 4121` (Postgres), `conn 88` (MySQL), `query <id>` (ClickHouse), `search <id>` (OpenSearch, uuid shortened); undefined when the id is unknown. */
function sessionLabel({ engine, sessionId, queryId }: StepQuerySession): string | undefined {
  switch (engine) {
    case "clickhouse": return queryId ? `query ${queryId}` : undefined;
    case "opensearch": return queryId ? `search ${queryId.replace(OPENSEARCH_QUERY_PREFIX, "").slice(0, OPENSEARCH_ID_LENGTH)}` : undefined;
  }
  if (sessionId === undefined) return undefined;
  switch (engine) {
    case "sqlserver": return `spid ${sessionId}`;
    case "postgres": return `pid ${sessionId}`;
    case "mysql": return `conn ${sessionId}`;
    default: return `${engine} ${sessionId}`;
  }
}

/** The connection's name and type, then where it points — host, user and database — and the server session, as copyable label badges. */
function QueryConnection({ connection, session }: { connection: StepQueryConnection | undefined; session: StepQuerySession | undefined }) {
  const host = connection?.host && connection.port ? `${connection.host}:${connection.port}` : connection?.host;
  const targets: [string, string | undefined][] = [["host", host], ["user", connection?.user], ["db", connection?.database], ["server", session?.server]];
  const sessionText = session && sessionLabel(session);
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px]" data-query-connection="">
      <UiDatabase className="shrink-0 text-muted-foreground" aria-hidden />
      {connection && <span className="font-medium">{connection.name}</span>}
      {connection && <span className="text-muted-foreground">{connection.type}</span>}
      {sessionText && (
        <span className="inline-flex min-w-0" data-query-session="" title={session?.queryId}>
          <Badge size="xs" tone="info" maxWidth={40}>{sessionText}</Badge>
        </span>
      )}
      {targets.map(([label, value]) =>
        value ? (
          <span key={label} className="inline-flex min-w-0" data-query-target={label}>
            <Badge variant="label" size="xs" label={label} value={value} maxWidth={48} />
          </span>
        ) : null,
      )}
    </div>
  );
}

function batchLabel({ batch, run }: { batch: number; run: number }): string {
  return run > 1 ? `batch ${batch} run ${run}` : `batch ${batch}`;
}

/** The program's batches that have ended, each with the rows it changed where reported. */
function QueryBatches({ batches }: { batches: StepQueryBatch[] }) {
  return (
    <div className="flex min-w-0 flex-wrap gap-1" data-query-batches="">
      {batches.map((batch) => (
        <Badge key={`${batch.batch}:${batch.run}`} size="xs" clickToCopy={false} tone="success">
          {batchLabel(batch)} done{batch.rowsAffected !== undefined ? ` · ${batch.rowsAffected} row(s)` : ""}
        </Badge>
      ))}
    </div>
  );
}

type DiagnoseMetric = {
  label: string;
  /** Postgres reports no CPU, IO or memory per session, so these stay hidden for it. */
  hiddenFor?: readonly string[];
  value: (sample: StepQuerySample) => string;
  tone?: (sample: StepQuerySample) => GaugeTone;
  /** Shown only when this holds (Blocked by, only while blocked). */
  when?: (sample: StepQuerySample) => boolean;
};

const NO_CPU_OR_IO = ["postgres"] as const;

const DIAGNOSE_METRICS: DiagnoseMetric[] = [
  { label: "State", value: (s) => s.state || s.command || "unknown" },
  { label: "Elapsed", value: (s) => formatDelay(s.elapsedMs ?? 0) },
  { label: "CPU", hiddenFor: NO_CPU_OR_IO, value: (s) => formatDelay(s.cpuMs ?? 0) },
  { label: "Logical reads", hiddenFor: NO_CPU_OR_IO, value: (s) => formatShort(s.logicalReads ?? 0) },
  { label: "Reads", hiddenFor: NO_CPU_OR_IO, value: (s) => formatShort(s.reads ?? 0) },
  { label: "Writes", hiddenFor: NO_CPU_OR_IO, value: (s) => formatShort(s.writes ?? 0) },
  { label: "Memory", hiddenFor: NO_CPU_OR_IO, value: (s) => formatBytes(s.memoryBytes ?? 0) },
  {
    label: "Wait",
    value: (s) => (s.waitType ? `${s.waitType}${s.waitMs ? ` ${formatDelay(s.waitMs)}` : ""}` : "none"),
    tone: (s) => (s.waitType ? "warning" : "neutral"),
  },
  { label: "Blocked by", value: (s) => String(s.blockedBy), tone: () => "danger", when: (s) => (s.blockedBy ?? 0) > 0 },
];

const NOT_REPORTED = "–";
const CLUSTER_TONE: Record<string, GaugeTone> = { green: "success", yellow: "warning", red: "danger" };
const reported = (value: number | undefined, format: (value: number) => string) => (value === undefined ? NOT_REPORTED : format(value));
const percent = (value: number | undefined) => reported(value, (v) => `${v}%`);

const OPENSEARCH_METRICS: DiagnoseMetric[] = [
  { label: "State", value: (s) => s.state || "unknown" },
  { label: "Elapsed", value: (s) => reported(s.elapsedMs, formatDelay) },
  { label: "CPU", value: (s) => reported(s.cpuMs, formatDelay) },
  { label: "Memory", value: (s) => reported(s.memoryBytes, formatBytes) },
  { label: "Cluster", value: (s) => s.status ?? "unknown", tone: (s) => CLUSTER_TONE[s.status ?? ""] ?? "neutral" },
  { label: "Heap %", value: (s) => percent(s.heapPercent) },
  { label: "Node CPU %", value: (s) => percent(s.cpuPercent) },
  { label: "Search queue", value: (s) => reported(s.searchQueue, formatShort) },
  { label: "Rejected", value: (s) => formatShort(s.searchRejected ?? 0), tone: () => "danger", when: (s) => (s.searchRejected ?? 0) > 0 },
];

type DiagnoseSpark = { key: string; label: string; hiddenFor?: readonly string[]; read: (s: StepQuerySample) => number };

const SQL_SPARKS: DiagnoseSpark[] = [
  { key: "cpu", label: "CPU", hiddenFor: NO_CPU_OR_IO, read: (s) => s.cpuMs ?? 0 },
  { key: "logicalReads", label: "Logical reads", hiddenFor: NO_CPU_OR_IO, read: (s) => s.logicalReads ?? 0 },
];

const OPENSEARCH_SPARKS: DiagnoseSpark[] = [
  { key: "heapPercent", label: "Heap %", read: (s) => s.heapPercent ?? 0 },
  { key: "searchQueue", label: "Search queue", read: (s) => s.searchQueue ?? 0 },
];

type QueryProgress = { label: string; percent?: number };

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/**
 * What the latest sample says about how far the statement has got. An OpenSearch
 * walk shows rows read of the total hits (indeterminate while the total is only a
 * lower bound or unknown); SQL Server shows percent complete and the server's
 * estimate of the time left. Undefined when the engine reports no progress.
 */
function queryProgress(sample: StepQuerySample): QueryProgress | undefined {
  if (sample.engine === "opensearch") {
    const { rowsRead, totalHits, pages } = sample;
    if (rowsRead === undefined) return undefined;
    const pageText = pages === undefined ? "" : ` · ${plural(pages, "page")}`;
    if (sample.totalRelation !== "eq" || !totalHits || totalHits < 0) return { label: `${formatShort(rowsRead)} rows${pageText}` };
    return { label: `${formatShort(rowsRead)} / ${formatShort(totalHits)}${pageText}`, percent: sample.percentComplete ?? Math.min(100, (rowsRead / totalHits) * 100) };
  }
  if (!sample.percentComplete) return undefined;
  const remaining = sample.estimatedRemainingMs ? ` · ${formatDelay(sample.estimatedRemainingMs)} remaining` : "";
  return { label: `${sample.percentComplete}%${remaining}`, percent: sample.percentComplete };
}

function QueryProgressBar({ progress }: { progress: QueryProgress }) {
  return (
    <div className="space-y-0.5" data-query-progress="">
      <div className="text-[11px] tabular-nums text-muted-foreground">{progress.label}</div>
      {progress.percent === undefined ? (
        <div role="progressbar" aria-label="Query progress" className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
        </div>
      ) : (
        <ProgressBar
          label="Query progress"
          total={100}
          segments={[{ count: progress.percent, color: "bg-primary", label: "complete" }]}
          formatValue={(v) => `${v}%`}
        />
      )}
    </div>
  );
}

/**
 * AutoDiagnose output for a slow statement: the latest sample of its server
 * session as metric tiles (those its engine reports), the sample count, a
 * progress bar where the engine reports progress, and trends across the samples
 * (CPU and logical reads for SQL; heap and search queue for OpenSearch). A
 * diagnose error — the sampler could not read the server's activity views —
 * shows as a warning; the query is unaffected.
 */
function QueryDiagnose({ samples, dropped, error, engine }: { samples: StepQuerySample[]; dropped: number | undefined; error: string | undefined; engine: string | undefined }) {
  const latest = samples[samples.length - 1];
  const sampleEngine = latest?.engine ?? engine;
  const metrics = sampleEngine === "opensearch" ? OPENSEARCH_METRICS : DIAGNOSE_METRICS;
  const sparks = sampleEngine === "opensearch" ? OPENSEARCH_SPARKS : SQL_SPARKS;
  const progress = latest && queryProgress(latest);
  const visible = (metric: { hiddenFor?: readonly string[] | undefined }) => !(sampleEngine && metric.hiddenFor?.includes(sampleEngine));
  const count = `${samples.length} sample${samples.length === 1 ? "" : "s"}${dropped ? ` · ${dropped} older dropped` : ""}`;
  return (
    <div className="min-w-0 space-y-1.5" data-query-diagnose="">
      {error && (
        <div className="flex items-start gap-1.5 text-[11px] text-yellow-700 dark:text-yellow-400" data-query-diagnose-error="">
          <UiWarningTriangle className="mt-px shrink-0" aria-hidden />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}
      {latest && (
        <>
          <div className="text-[10px] uppercase tracking-wide text-muted-foreground" data-query-diagnose-count="">{count}</div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1">
            {metrics.filter((m) => visible(m) && (m.when?.(latest) ?? true)).map((m) => (
              <MetricTile key={m.label} label={m.label} value={m.value(latest)} tone={m.tone?.(latest) ?? "neutral"} />
            ))}
          </div>
          {progress && <QueryProgressBar progress={progress} />}
          {latest.waitResource && (
            <div className="break-all font-mono text-[11px] text-muted-foreground" data-query-diagnose-wait-resource="">{latest.waitResource}</div>
          )}
          {samples.length > 1 && (
            <div className="flex flex-wrap gap-3">
              {sparks.filter(visible).map((spark) => (
                <div key={spark.key} className="flex items-center gap-1.5 text-[10px] text-muted-foreground" data-query-spark={spark.key}>
                  <span>{spark.label}</span>
                  <Sparkline values={samples.map(spark.read)} width={96} height={22} />
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ── Wait ────────────────────────────────────────────────────────────────────

const OUTCOME_BADGE: Record<WaitOutcome, { label: string; tone: BadgeTone }> = {
  satisfied: { label: "Satisfied", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  timeout: { label: "Timed out", tone: "warning" },
};

function WaitConditionRow({ condition, expression, decisive, wait }: { condition: WaitCondition; expression: string; decisive: boolean; wait: WaitDetail }) {
  const { label, tone } = OUTCOME_BADGE[wait.outcome];
  return (
    <li className="flex min-w-0 items-center gap-2" data-wait-condition={condition} {...(decisive ? { "data-wait-decisive": "" } : {})}>
      <span className="w-14 shrink-0 text-muted-foreground">{condition}</span>
      <code className="min-w-0 shrink break-words font-mono">{expression}</code>
      {decisive && <Badge size="xs" clickToCopy={false} tone={tone}>{label}</Badge>}
    </li>
  );
}

/**
 * The wait's conditions (the deciding one carries the outcome), elapsed time and
 * schedule. `onViewOutputs` links to the host's Outputs tab; without it the
 * observed outputs render inline, collapsed to depth 1, inside the details.
 */
export function StepWait({ wait, onViewOutputs }: { wait: WaitDetail; onViewOutputs?: () => void }) {
  const { policy } = wait;
  const schedule = policySummary(policy);
  const decidedBy = waitDecidedBy(wait);
  const inlineOutputs = wait.outputs !== undefined && !onViewOutputs;
  return (
    <section className="min-w-0 text-[11px]" data-step-section="wait">
      <div className="flex min-w-0 items-center gap-2" data-wait-summary="">
        <span className="shrink-0 text-muted-foreground">Wait</span>
        <Badge size="xs" clickToCopy={false}>{formatDelay(wait.durationMs)}</Badge>
        {wait.outputs !== undefined && onViewOutputs && (
          <Button type="button" variant="link" size="sm" className="h-auto px-0 text-[11px]" onClick={onViewOutputs}>View outputs</Button>
        )}
      </div>
      <ul className="mt-1 space-y-0.5" data-wait-conditions="">
        <WaitConditionRow condition="until" expression={policy.until ?? "Service readiness"} decisive={decidedBy === "until"} wait={wait} />
        {policy.failWhen && <WaitConditionRow condition="failWhen" expression={policy.failWhen} decisive={decidedBy === "failWhen"} wait={wait} />}
      </ul>
      {(schedule || wait.error || wait.trace || inlineOutputs) && (
        <details className="mt-1 text-muted-foreground" open={wait.outcome !== "satisfied"}>
          <summary className="cursor-pointer">Wait details</summary>
          <div className="mt-1 space-y-1 break-words">
            {schedule && <p>{schedule}</p>}
            {wait.error && <p className="text-destructive">{wait.error}</p>}
            {wait.trace && <pre className="whitespace-pre-wrap">{wait.trace}</pre>}
            {inlineOutputs && (
              <div className="min-w-0" data-wait-outputs="">
                <div className="text-[10px] uppercase tracking-wide">Outputs</div>
                <JsonView data={wait.outputs} defaultOpenDepth={1} />
              </div>
            )}
          </div>
        </details>
      )}
    </section>
  );
}

// ── Execution header ────────────────────────────────────────────────────────

const STATE_TONE: Record<string, BadgeTone> = { passed: "success", failed: "danger", warned: "warning", timedout: "warning", running: "info" };

function basename(path: string): string {
  return path.split("/").filter(Boolean).at(-1) ?? path;
}

function stepPosition({ rowIndex, line }: ExecutionHeader): string | undefined {
  // gavel numbers steps and table rows from 1.
  if (rowIndex !== undefined) return `step #${rowIndex}`;
  return line !== undefined ? `line ${line}` : undefined;
}

/**
 * Where a fixture step came from (file · step · section), its execution kind and state, and when it ran.
 * A typed step's kind is already the detail header's tool badge, so an execution kind equal to it is not repeated.
 */
export function ExecutionHeaderView({ header, stepKind }: { header: ExecutionHeader; stepKind?: string }) {
  const place = [stepPosition(header), header.sectionPath].filter(Boolean).join(" · ");
  const kind = header.kind !== stepKind ? header.kind : undefined;
  const window = executionWindow(header);
  if (!header.file && !place && !kind && !header.state && !window && header.durationNs === undefined) return null;
  return (
    <div className="min-w-0 space-y-1" data-execution-header="">
      {(header.file || place) && <ExecutionPlace file={header.file} place={place} />}
      <ExecutionStatus kind={kind} state={header.state} window={window} durationNs={header.durationNs} />
    </div>
  );
}

function executionWindow({ startedAt, finishedAt }: ExecutionHeader): string | undefined {
  if (!startedAt) return undefined;
  return finishedAt ? `${clockTime(startedAt)} → ${clockTime(finishedAt)}` : `started ${clockTime(startedAt)}`;
}

function ExecutionPlace({ file, place }: { file: string | undefined; place: string }) {
  return (
    <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-xs">
      {file && <span className="font-medium" title={file}>{basename(file)}</span>}
      {file && place && <span className="text-muted-foreground">·</span>}
      {place && <span className="min-w-0 break-words text-muted-foreground">{place}</span>}
    </div>
  );
}

function ExecutionStatus({ kind, state, window, durationNs }: { kind: string | undefined; state: string | undefined; window: string | undefined; durationNs: number | undefined }) {
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
      {kind && <Badge size="xs" clickToCopy={false}>{kind}</Badge>}
      {state && <Badge size="xs" clickToCopy={false} tone={STATE_TONE[state] ?? "neutral"}>{state}</Badge>}
      {window && <span className="font-mono">{window}</span>}
      {durationNs !== undefined && <span>{formatTestDuration(durationNs)}</span>}
    </div>
  );
}

/**
 * A step's failure as error details with a Copy button. The first text is the cause; later ones (the deciding
 * condition) follow it on their own lines, and line breaks of multi-line causes are kept.
 */
export function FailureCallout({ title, texts, references = [] }: { title: string; texts: string[]; references?: BriefFact[] }) {
  // References are where the evidence lives on disk (the run's results file, a
  // record store's database): shown under More details and part of the copy.
  return (
    <div data-failure-callout="">
      <ErrorDetails title={title} diagnostics={{ message: texts.join("\n"), context: references.map(({ label, value }) => [label, value]) }} />
    </div>
  );
}

// ── Failed tests ────────────────────────────────────────────────────────────

// Repeated entries share content, so the key carries the occurrence count rather than the array index.
function keyByOccurrence<T>(items: T[], base: (item: T) => string): { key: string; item: T }[] {
  const seen = new Map<string, number>();
  return items.map((item) => {
    const prefix = base(item);
    const occurrence = seen.get(prefix) ?? 0;
    seen.set(prefix, occurrence + 1);
    return { key: `${prefix}#${occurrence}`, item };
  });
}

function eventKey({ type, status, text, url, detail }: WatcherEvent): string {
  return [type, status, text, url, detail].join(":");
}

function failedLeaves(node: Test): Test[] {
  if (!node.children?.length) return node.failed || node.timed_out ? [node] : [];
  return node.children.flatMap(failedLeaves);
}

/** A test step's failing cases: name, location and the assertion message of each. */
export function StepFailedTestsSection({ node }: { node: Test }) {
  const failed = node.children?.length ? failedLeaves(node) : [];
  if (failed.length === 0) return null;
  return (
    <Section name="failed-tests" title={`Failed tests (${failed.length})`}>
      <ul className="space-y-1.5">
        {keyByOccurrence(failed, (test) => test.task_id ?? test.name).map(({ key, item: test }) => (
          <li key={key} className={cn("space-y-0.5 rounded border px-2 py-1.5", ALERT_ROW)} data-failed-test={test.name}>
            <div className="flex min-w-0 items-baseline gap-2 text-sm">
              <span className="min-w-0 break-words font-medium">{test.name}</span>
              {test.file && (
                <span className="shrink-0 font-mono text-[11px] opacity-80">{test.line ? `${test.file}:${test.line}` : test.file}</span>
              )}
              {test.duration !== undefined && <span className="ml-auto shrink-0 text-[11px] opacity-80">{formatTestDuration(test.duration)}</span>}
            </div>
            {test.message && <pre className="whitespace-pre-wrap break-words font-mono text-xs">{test.message}</pre>}
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ── Exports ─────────────────────────────────────────────────────────────────

function ExportsTable({ exports }: { exports: StepExport[] }) {
  return (
    <table className="w-full table-fixed border-collapse text-left text-[11px]">
      <thead className="text-muted-foreground">
        <tr className="border-b border-border">
          <th className="w-[28%] py-1 pr-2 font-medium">Name</th>
          <th className="py-1 pr-2 font-medium">Value</th>
          <th className="w-[18%] py-1 font-medium">Step</th>
        </tr>
      </thead>
      <tbody className="font-mono">
        {exports.map((entry) => (
          <tr key={entry.name} className="border-b border-border/60 align-top last:border-0">
            <td className="break-words py-1 pr-2">{entry.name}</td>
            <td className="break-all py-1 pr-2">{formatExportValue(entry.value)}</td>
            <td className="break-words py-1 text-muted-foreground">{entry.step}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ── Watcher events ──────────────────────────────────────────────────────────

function isAlarming(event: WatcherEvent): boolean {
  return event.type === "alert" || event.type === "pageerror" || (event.type === "response" && (event.status ?? 0) >= 400);
}

function EventRow({ event }: { event: WatcherEvent }) {
  const alarming = isAlarming(event);
  return (
    <li
      className={cn("space-y-0.5 rounded border px-2 py-1 text-[11px]", alarming ? ALERT_ROW : "border-border")}
      data-event-type={event.type}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Badge size="xs" clickToCopy={false} tone={alarming ? "danger" : "neutral"}>{event.type}</Badge>
        {event.status !== undefined && <span className="font-mono">{event.status}</span>}
        {event.text && <span className={cn("min-w-0 break-words", event.type === "alert" && "font-medium")}>{event.text}</span>}
      </div>
      {event.url && <div className="break-all font-mono text-[10px] opacity-80">{event.url}</div>}
      {event.detail && <p className="whitespace-pre-wrap break-words">{event.detail}</p>}
    </li>
  );
}

// ── Whole step ──────────────────────────────────────────────────────────────

/** Execution sections for a typed fixture step; final outputs render separately. */
export function StepKindSections({ step, renderWait, fileUrl }: { step: StepDetail; renderWait?: (wait: WaitDetail) => ReactNode; fileUrl?: (path: string) => string }) {
  const selectTab = useSelectDetailTab();
  const viewOutputs = selectTab && step.outputs !== undefined ? () => selectTab("outputs") : undefined;
  const files = (step.files ?? []).filter((file) => !isPdfFile(file));
  return (
    <>
      {files.length > 0 && (
        <Section name="files" title="Files">
          <StepFiles files={files} fileUrl={fileUrl} />
        </Section>
      )}
      {step.wait && (renderWait ? renderWait(step.wait) : <StepWait wait={step.wait} {...(viewOutputs ? { onViewOutputs: viewOutputs } : {})} />)}
      {step.events.length > 0 && (
        <Section name="events" title="Events">
          <ul className="space-y-1">
            {keyByOccurrence(step.events, eventKey).map(({ key, item }) => (
              <EventRow key={key} event={item} />
            ))}
          </ul>
        </Section>
      )}
      {step.exports.length > 0 && (
        <Section name="exports" title="Exports">
          <ExportsTable exports={step.exports} />
        </Section>
      )}
    </>
  );
}

function StepFiles({ files, fileUrl }: { files: StepFile[]; fileUrl: ((path: string) => string) | undefined }) {
  return fileUrl ? <StepFilesView files={files} fileUrl={fileUrl} /> : <MalformedNotice>The step attached files but the host passed no fileUrl to serve them.</MalformedNotice>;
}

/** The step's attached PDFs, shown in their own detail tab. */
export function StepPdfFiles({ files, fileUrl }: { files: StepFile[]; fileUrl?: (path: string) => string }) {
  return (
    <div className="min-w-0 p-density-4" data-step-section="pdf">
      <StepFiles files={files} fileUrl={fileUrl} />
    </div>
  );
}

export function StepOutputs({ outputs }: { outputs: unknown }) {
  return (
    <div className="min-w-0 p-density-4" data-step-section="outputs">
      <JsonView data={outputs} />
    </div>
  );
}

/** Shown in place of the sections when `detail.step` is present but breaks the contract. */
// ── Source ──────────────────────────────────────────────────────────────────

/** The YAML or markdown lines a failed step was written as, under its file and line range. */
type SourceView = "source" | "resolved";

const SOURCE_VIEWS: SegmentedOption<SourceView>[] = [
  { id: "source", label: "Source" },
  { id: "resolved", label: "Resolved" },
];

export function StepSourceSection({ result }: { result: StepSourceResult }) {
  const [view, setView] = useState<SourceView>("source");
  if (result.kind === "none") return null;
  if (result.kind === "invalid") {
    return (
      <div data-step-source="">
        <Section name="source" title="Source">
          <MalformedNotice>Malformed source detail: {result.error}</MalformedNotice>
        </Section>
      </div>
    );
  }
  const { source } = result;
  const location = <span className="font-mono text-[11px] text-muted-foreground" title={source.file}>{basename(source.file)}:{source.line}-{source.endLine}</span>;
  const resolvable = source.resolved !== undefined || source.resolvedError !== undefined;
  const resolved = resolvable && view === "resolved";
  // The toggle sits in the section header, outside the content/error branch, so it
  // stays mounted (and focused) when switching views.
  const toggle = resolvable && !source.error ? (
    <SegmentedControl size="sm" aria-label="Source view" value={view} options={SOURCE_VIEWS} onChange={setView} />
  ) : undefined;
  return (
    <div data-step-source="">
      <Section name="source" title="Source" aside={<span className="flex items-center gap-2">{toggle}{location}</span>}>
        {source.error ? (
          <div className={cn("rounded border px-2 py-1 text-xs", ALERT_ROW)}>Source unavailable: {source.error}</div>
        ) : resolved && source.resolvedError ? (
          <div role="alert" className={cn("rounded border px-2 py-1 text-xs", ALERT_ROW)}>Could not resolve templates: {source.resolvedError}</div>
        ) : (
          <CodeBlock language={source.language} source={(resolved ? source.resolved : source.text) ?? ""} copyable />
        )}
        {source.moreLines ? <div className="text-[11px] text-muted-foreground">… {source.moreLines} more lines</div> : null}
      </Section>
    </div>
  );
}

function MalformedNotice({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded border border-red-500/60 bg-red-500/10 px-2 py-1 text-xs text-red-700 dark:text-red-400">
      {children}
    </div>
  );
}

export function MalformedStepDetail({ error }: { error: string }) {
  return <MalformedNotice>Malformed step detail: {error}</MalformedNotice>;
}
