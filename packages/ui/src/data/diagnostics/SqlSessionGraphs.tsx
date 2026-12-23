import type { ReactNode } from "react";
import { formatBytes, formatDuration } from "../../lib/format";
import { TrendChart } from "../charts/TrendChart";
import { ProgressBar } from "../ProgressBar";
import {
  axisScale,
  clock,
  formatBytesPerMin,
  formatSignedBytes,
  rollbackEstimateText,
  sessionLogRows,
  trackingSeries,
  transactionAgeMs,
  type SqlSessionAxisKind,
  type SqlSessionDetailData,
  type SqlSessionLogRow,
  type SqlSessionRates,
  type SqlSessionSeries,
} from "./sql-session";

export function Section({ title, summary, samples, children }: { title: string; summary?: ReactNode; samples?: number; children: ReactNode }) {
  return (
    <section aria-label={title} data-samples={samples} className="min-w-0 space-y-2 rounded-md border border-border p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</h3>
        {summary && <span className="truncate font-mono text-xs">{summary}</span>}
      </div>
      {children}
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="break-words font-mono text-xs">{children}</dd>
    </div>
  );
}

function fillColor(fraction: number): string {
  if (fraction >= 0.9) return "bg-red-500";
  if (fraction >= 0.7) return "bg-yellow-500";
  return "bg-green-500";
}

function LogRow({ row, latest, rates }: { row: SqlSessionLogRow; latest: SqlSessionDetailData; rates: SqlSessionRates }) {
  const { database, transaction, log } = row;
  const age = transaction && transactionAgeMs(latest, transaction);
  const rate = rates.logUsedBytesPerMin[database];
  const fileUsed = log?.logUsedBytes;
  const fileSize = log?.logSizeBytes;
  const fileKnown = fileUsed != null && fileSize != null && fileSize > 0;
  return (
    <div className="space-y-2" data-database={database}>
      <div className="font-mono text-sm font-semibold">{database}</div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">
        {transaction && (
          <>
            <Field label="Transaction">{transaction.transactionId} {transaction.name}</Field>
            <Field label="State">{transaction.state}</Field>
            <Field label="Database state">{transaction.databaseState}</Field>
            {transaction.beganAt && <Field label="Began">{new Date(transaction.beganAt).toLocaleString()}</Field>}
            {age !== undefined && <Field label="Age">{formatDuration(age)}</Field>}
            <Field label="Log used">
              {formatBytes(transaction.logBytesUsed)} of {formatBytes(transaction.logBytesReserved)} reserved
            </Field>
            <Field label="Log records">{transaction.logRecords.toLocaleString()}</Field>
          </>
        )}
        {log && (
          <>
            <Field label="Reuse wait">{log.logReuseWait}</Field>
            <Field label="Recovery model">{log.recoveryModel}</Field>
          </>
        )}
        <Field label="Log-used rate">{rate === undefined ? "—" : formatBytesPerMin(rate)}</Field>
      </dl>
      {fileKnown && (
        <div className="space-y-1">
          <ProgressBar
            label={`${database} log file used`}
            total={fileSize}
            segments={[{ count: fileUsed, color: fillColor(fileUsed / fileSize), label: "used" }]}
            formatValue={formatBytes}
          />
          <div className="font-mono text-xs text-muted-foreground">
            log file {formatBytes(fileUsed)} of {formatBytes(fileSize)} ({Math.round((fileUsed / fileSize) * 100)}%)
          </div>
        </div>
      )}
    </div>
  );
}

function Graph({ times, series, kind }: { times: string[]; series: SqlSessionSeries[]; kind: SqlSessionAxisKind }) {
  const { series: scaled, format } = axisScale(kind, series);
  return <TrendChart x={times} series={scaled} width={400} height={140} variant="area" yFormat={format} xFormat={clock} />;
}

function withRate(value: string, rate: number | undefined): string {
  return rate === undefined ? value : `${value} (${formatBytesPerMin(rate)})`;
}

/** The figures of a tracked session over time, then each database's transaction and log file as last sampled. */
export function SessionGraphs({ samples, rates }: { samples: SqlSessionDetailData[]; rates: SqlSessionRates }) {
  const latest = samples[samples.length - 1]!;
  const { times, tempdb, logUsed, cpu, logicalReads } = trackingSeries(samples);
  const { cpuMs, logicalReads: reads } = latest.sample;
  const rows = sessionLogRows(latest);
  const logBytes = latest.transactions.reduce((sum, transaction) => sum + transaction.logBytesUsed, 0);
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Section title="TempDB" samples={samples.length} summary={withRate(formatSignedBytes(latest.tempdb.totalBytes), rates.tempdbBytesPerMin)}>
        <Graph times={times} series={tempdb} kind="bytes" />
      </Section>
      <Section title="Transaction log" summary={formatBytes(logBytes)}>
        <Graph times={times} series={logUsed} kind="bytes" />
      </Section>
      <Section title="CPU time" summary={cpuMs == null ? "—" : formatDuration(cpuMs)}>
        <Graph times={times} series={cpu} kind="ms" />
      </Section>
      <Section title="Logical reads" summary={reads == null ? "—" : reads.toLocaleString()}>
        <Graph times={times} series={logicalReads} kind="count" />
      </Section>
      {rows.length > 0 && (
        <div className="md:col-span-2">
          <Section title="Transactions by database">
            <div className="space-y-3 divide-y divide-border/50">
              {rows.map((row) => (
                <LogRow key={row.database} row={row} latest={latest} rates={rates} />
              ))}
            </div>
          </Section>
        </div>
      )}
    </div>
  );
}

export function UndoSection({ latest, rates }: { latest: SqlSessionDetailData; rates: SqlSessionRates }) {
  const percent = latest.sample.percentComplete;
  return (
    <Section title="Undo">
      {percent == null ? (
        <div className="text-xs">Rolling back; the server reports no progress.</div>
      ) : (
        <div className="space-y-1">
          <ProgressBar
            label="Rollback progress"
            total={100}
            segments={[{ count: percent, color: "bg-blue-500", label: "complete" }]}
            formatValue={(value) => `${value}%`}
          />
          <div className="font-mono text-xs">{percent.toFixed(1)}% complete</div>
        </div>
      )}
      <div className="font-mono text-xs text-muted-foreground">
        {rates.rollback ? rollbackEstimateText(rates.rollback) : "estimating time left…"}
      </div>
    </Section>
  );
}
