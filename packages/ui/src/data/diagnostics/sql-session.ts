import { formatBytes, formatDuration } from "../../lib/format";

/**
 * A row of a SQL Server process listing. Durations are nanoseconds (Go
 * `time.Duration` on the wire), sizes are bytes.
 */
export type SqlSessionProcess = {
  sessionId: number;
  status: string;
  login: string;
  host: string;
  program: string;
  database: string;
  command: string;
  blockedBy: number;
  waitType?: string;
  waitDuration: number;
  duration: number;
  cpuTime: number;
  logicalReads: number;
  lastBatch: string;
  sql?: string;
  size: number;
};

/** The session's own row at the sampling instant, with the progress fields the listing leaves out. */
export type SqlSessionSample = {
  sessionId: number;
  state: string;
  command: string;
  waitType: string;
  waitMs?: number | null;
  elapsedMs: number;
  cpuMs?: number | null;
  logicalReads?: number | null;
  reads?: number | null;
  writes?: number | null;
  memoryBytes?: number | null;
  openTransactions: number;
  sql: string;
  percentComplete?: number | null;
  estimatedRemainingMs?: number | null;
  transactionId?: string;
  transactionState?: string;
  rowsReturned?: number;
  transactionLogRecords?: number;
  transactionLogBytesUsed?: number;
  transactionLogBytesReserved?: number;
};

export type SqlSessionTempdb = {
  userObjectBytes: number;
  internalObjectBytes: number;
  totalBytes: number;
};

/** One database the session's transactions touch. */
export type SqlSessionTransaction = {
  transactionId: string;
  name: string;
  beganAt?: string;
  state: string;
  database: string;
  databaseState: string;
  logRecords: number;
  logBytesUsed: number;
  logBytesReserved: number;
};

export type SqlSessionDatabaseLog = {
  database: string;
  recoveryModel: string;
  logReuseWait: string;
  logSizeBytes: number | null;
  logUsedBytes: number | null;
};

/** One sampling of a session, mirroring commons-db `sqlactivity.SessionDetail` JSON. */
export type SqlSessionDetailData = {
  /** RFC3339 server clock at the sampling instant. */
  serverTime: string;
  sample: SqlSessionSample;
  tempdb: SqlSessionTempdb;
  transactions: SqlSessionTransaction[];
  logs: SqlSessionDatabaseLog[];
  rollback: boolean;
};

export type SqlSessionRollbackEstimate = {
  remainingMs: number;
  /** `server` is SQL Server's own estimate; `trend` extrapolates the falling log-used figure. */
  source: "server" | "trend";
};

export type SqlSessionRates = {
  /** Total tempdb growth over the buffer, bytes per minute (negative when shrinking). */
  tempdbBytesPerMin?: number;
  /** Log-used growth per database over the buffer, bytes per minute. */
  logUsedBytesPerMin: Record<string, number>;
  /** Present only while the latest sample is rolling back and a time left can be given. */
  rollback?: SqlSessionRollbackEstimate;
};

type Point = { minute: number; value: number };

function parseTime(field: string, value: string): number {
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw new Error(`SqlSessionDetail: malformed ${field} ${JSON.stringify(value)}`);
  return ms;
}

function sampleMinute(detail: SqlSessionDetailData): number {
  return parseTime("serverTime", detail.serverTime) / 60_000;
}

/** Throws on a sample whose timestamps are not RFC3339, so a contract break surfaces as a load error. */
export function assertSqlSessionDetail(detail: SqlSessionDetailData): void {
  parseTime("serverTime", detail.serverTime);
  for (const tx of detail.transactions) if (tx.beganAt) parseTime(`transaction ${tx.transactionId} beganAt`, tx.beganAt);
}

/** Milliseconds a transaction has been open at the sample's server time; undefined when it carries no start. */
export function transactionAgeMs(detail: SqlSessionDetailData, tx: SqlSessionTransaction): number | undefined {
  if (!tx.beganAt) return undefined;
  return Math.max(0, parseTime("serverTime", detail.serverTime) - parseTime("beganAt", tx.beganAt));
}

function ratePerMin(points: Point[]): number | undefined {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last || last.minute <= first.minute) return undefined;
  return (last.value - first.value) / (last.minute - first.minute);
}

function logUsedByDatabase(detail: SqlSessionDetailData): Map<string, number> {
  const used = new Map<string, number>();
  for (const tx of detail.transactions) used.set(tx.database, (used.get(tx.database) ?? 0) + tx.logBytesUsed);
  return used;
}

/**
 * Growth rates over a tracking buffer, oldest sample first: first sample to last, per minute of
 * server time. Rollback time left comes from the server's estimate when the last sample carries
 * one, else from how fast total log use is falling.
 */
export function trackingRates(samples: SqlSessionDetailData[]): SqlSessionRates {
  const minutes = samples.map(sampleMinute);
  const rates: SqlSessionRates = { logUsedBytesPerMin: {} };

  const tempdb = ratePerMin(samples.map((s, i) => ({ minute: minutes[i]!, value: s.tempdb.totalBytes })));
  if (tempdb !== undefined) rates.tempdbBytesPerMin = tempdb;

  const perDatabase = new Map<string, Point[]>();
  const total: Point[] = [];
  samples.forEach((sample, i) => {
    let sum = 0;
    for (const [database, value] of logUsedByDatabase(sample)) {
      sum += value;
      const points = perDatabase.get(database) ?? [];
      points.push({ minute: minutes[i]!, value });
      perDatabase.set(database, points);
    }
    total.push({ minute: minutes[i]!, value: sum });
  });
  for (const [database, points] of perDatabase) {
    const rate = ratePerMin(points);
    if (rate !== undefined) rates.logUsedBytesPerMin[database] = rate;
  }

  const last = samples[samples.length - 1];
  if (last?.rollback) {
    const server = last.sample.estimatedRemainingMs;
    const trend = ratePerMin(total);
    const remaining = total[total.length - 1]!.value;
    if (server != null) rates.rollback = { remainingMs: server, source: "server" };
    else if (trend !== undefined && trend < 0 && remaining > 0) {
      rates.rollback = { remainingMs: (remaining / -trend) * 60_000, source: "trend" };
    }
  }
  return rates;
}

/** Nanoseconds as µs, ms or s; a dash for zero. */
export function formatNanos(ns: number): string {
  if (!ns) return "—";
  const ms = ns / 1_000_000;
  if (ms < 1) return `${(ms * 1000).toFixed(0)}µs`;
  if (ms < 1000) return `${ms.toFixed(0)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

type SqlSessionRow = [label: string, value: string];

/** What identifies a session: the values that stay put while it runs. */
export function sessionPropertyRows(process: SqlSessionProcess): SqlSessionRow[] {
  return [
    ["Login", process.login],
    ["Host", process.host],
    ["Program", process.program],
    ["Database", process.database],
    ["SQL size", formatBytes(process.size)],
    ["Last batch", process.lastBatch],
  ];
}

/** What a session is doing: as listed, or as last sampled, which adds the figures the listing leaves out. */
export function sessionStateRows(process: SqlSessionProcess, sample?: SqlSessionSample): SqlSessionRow[] {
  const wait = (type: string | undefined, ns: number) => (type ? `${type} (${formatNanos(ns)})` : "");
  if (!sample) {
    return [
      ["Status", process.status],
      ["Command", process.command],
      ["Duration", formatNanos(process.duration)],
      ["Wait", wait(process.waitType, process.waitDuration)],
      ["CPU time", formatNanos(process.cpuTime)],
      ["Logical reads", String(process.logicalReads)],
    ];
  }
  const count = (value: number | null | undefined) => (value == null ? "" : String(value));
  return [
    ["Status", sample.state],
    ["Command", sample.command],
    ["Duration", formatNanos(sample.elapsedMs * 1_000_000)],
    ["Wait", wait(sample.waitType, (sample.waitMs ?? 0) * 1_000_000)],
    ["CPU time", sample.cpuMs == null ? "" : formatNanos(sample.cpuMs * 1_000_000)],
    ["Logical reads", count(sample.logicalReads)],
    ["Physical reads", count(sample.reads)],
    ["Writes", count(sample.writes)],
    ["Memory", sample.memoryBytes == null ? "" : formatBytes(sample.memoryBytes)],
    ["Open transactions", String(sample.openTransactions)],
  ];
}

export type SqlSessionSeries = { label: string; values: (number | null)[] };

/** Graph series over a tracking buffer; a sample without a figure is null, drawn as a gap. */
export function trackingSeries(samples: SqlSessionDetailData[]) {
  const logs = samples.map(logUsedByDatabase);
  const databases = [...new Set(logs.flatMap((log) => [...log.keys()]))];
  return {
    times: samples.map((s) => s.serverTime),
    tempdb: [
      { label: "User objects", values: samples.map((s) => s.tempdb.userObjectBytes) },
      { label: "Internal objects", values: samples.map((s) => s.tempdb.internalObjectBytes) },
    ],
    logUsed: databases.map((label) => ({ label, values: logs.map((log) => log.get(label) ?? null) })),
    cpu: [{ label: "CPU time", values: samples.map((s) => s.sample.cpuMs ?? null) }],
    logicalReads: [{ label: "Logical reads", values: samples.map((s) => s.sample.logicalReads ?? null) }],
  } satisfies Record<string, string[] | SqlSessionSeries[]>;
}

/** Local 24-hour time: short enough for axis labels not to collide. */
export function clock(time: string): string {
  return new Date(time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
}

const AXIS_UNITS = {
  bytes: [["B", 1], ["KB", 1024], ["MB", 1024 ** 2], ["GB", 1024 ** 3], ["TB", 1024 ** 4]],
  ms: [["ms", 1], ["s", 1000], ["min", 60_000], ["h", 3_600_000]],
  count: [["", 1], ["K", 1000], ["M", 1_000_000], ["B", 1_000_000_000]],
} satisfies Record<string, [string, number][]>;

export type SqlSessionAxisKind = keyof typeof AXIS_UNITS;

/** Scales series to the largest unit their peak fills, so round axis ticks are round in that unit. */
export function axisScale(kind: SqlSessionAxisKind, series: SqlSessionSeries[]) {
  const peak = Math.max(0, ...series.flatMap((s) => s.values.map((value) => Math.abs(value ?? 0))));
  const units: [string, number][] = AXIS_UNITS[kind];
  const [unit, size] = units.findLast(([, size]) => peak >= size) ?? units[0]!;
  return {
    series: series.map((s) => ({ ...s, values: s.values.map((value) => (value === null ? null : value / size)) })),
    format: (value: number) => `${Number(value.toFixed(2))}${kind === "count" ? "" : " "}${unit}`,
  };
}

export type SqlSessionLogRow = {
  database: string;
  transaction?: SqlSessionTransaction;
  log?: SqlSessionDatabaseLog;
};

/** One row per database: its transaction (if the session has one there) joined to its log file figures. */
export function sessionLogRows(detail: SqlSessionDetailData): SqlSessionLogRow[] {
  const rows = new Map<string, SqlSessionLogRow>();
  for (const transaction of detail.transactions) rows.set(transaction.database, { database: transaction.database, transaction });
  for (const log of detail.logs) rows.set(log.database, { ...rows.get(log.database), database: log.database, log });
  return [...rows.values()];
}

// tempdb counters are alloc minus dealloc across session and task views, so a value can dip below zero.
export function formatSignedBytes(value: number): string {
  return value < 0 ? `-${formatBytes(-value)}` : formatBytes(value);
}

export function formatBytesPerMin(value: number): string {
  return `${value < 0 ? "-" : "+"}${formatBytes(Math.abs(value), { suffix: "/min" })}`;
}

export function rollbackEstimateText(estimate: SqlSessionRollbackEstimate): string {
  const left = `about ${formatDuration(estimate.remainingMs)} left`;
  return estimate.source === "server" ? `${left} (server estimate)` : `${left} (estimate from log use)`;
}

function trackedLines(detail: SqlSessionDetailData, rates?: SqlSessionRates): string[] {
  const { tempdb } = detail;
  const growth = rates?.tempdbBytesPerMin;
  const lines = [
    `TempDB: user ${formatSignedBytes(tempdb.userObjectBytes)}, internal ${formatSignedBytes(tempdb.internalObjectBytes)}, total ${formatSignedBytes(tempdb.totalBytes)}` +
      (growth === undefined ? "" : `, growth ${formatBytesPerMin(growth)}`),
  ];
  for (const { database, transaction, log } of sessionLogRows(detail)) {
    const parts: string[] = [];
    if (transaction) {
      parts.push(
        `transaction ${transaction.transactionId} ${transaction.state}`,
        `used ${formatBytes(transaction.logBytesUsed)} of ${formatBytes(transaction.logBytesReserved)} reserved`,
      );
    }
    if (log) {
      if (log.logUsedBytes != null && log.logSizeBytes != null) {
        parts.push(`file ${formatBytes(log.logUsedBytes)} of ${formatBytes(log.logSizeBytes)}`);
      }
      parts.push(`reuse wait ${log.logReuseWait}`, log.recoveryModel);
    }
    const rate = rates?.logUsedBytesPerMin[database];
    if (rate !== undefined) parts.push(formatBytesPerMin(rate));
    lines.push(`Log ${database}: ${parts.join(", ")}`);
  }
  if (detail.rollback) {
    const percent = detail.sample.percentComplete;
    const parts = [percent == null ? "rolling back" : `${percent.toFixed(1)}% complete`];
    if (rates?.rollback) parts.push(rollbackEstimateText(rates.rollback));
    lines.push(`Undo: ${parts.join(", ")}`);
  }
  return lines;
}

/**
 * Plain text of a session for the clipboard: the session, blocker, properties and state, then the
 * tracked tempdb, log and undo figures when a sample is given, then the SQL.
 */
export function sessionDetailText(process: SqlSessionProcess, detail?: SqlSessionDetailData, rates?: SqlSessionRates): string {
  const rows: [string, string][] = [
    ["Session", String(process.sessionId)],
    ...(process.blockedBy > 0 ? [["Blocked by", String(process.blockedBy)] as [string, string]] : []),
    ...sessionPropertyRows(process),
    ...sessionStateRows(process, detail?.sample),
  ];
  const sections = [rows.map(([label, value]) => `${label}: ${value || "—"}`).join("\n")];
  if (detail) sections.push(trackedLines(detail, rates).join("\n"));
  if (process.sql) sections.push(process.sql);
  return sections.join("\n\n");
}
