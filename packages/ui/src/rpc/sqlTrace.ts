import type { OperationCatalogProps } from "./OperationCatalog";
export interface SqlServerEvent {
  name: string;
  timestamp: string;
  duration: number;
  cpu_time: number;
  logical_reads: number;
  physical_reads: number;
  writes: number;
  row_count: number;
  database_name: string;
  client_app_name: string;
  client_hostname: string;
  username: string;
  session_id: number;
  raw_statement?: string;
  statement: string;
  statement_type?: string;
  tables?: string[];
  error_number?: number;
  error_message?: string;
  // The object a schema-change event (object_created/altered/deleted) changed,
  // and its SQL Server object type (USRTAB, INDEX, PROC, …). object_name is
  // also the procedure an rpc_completed ran.
  object_name?: string;
  object_type?: string;
  additional_fields?: Record<string, unknown> | undefined;
}

export interface SqlTraceReport {
  events: number;
  errors?: number;
  /** Inner statements whose cost a parent event already accounts for. */
  nested?: number;
  /** Wall-clock first event → last event, in nanoseconds. */
  window: number;
  duration: number;
  avg_duration: number;
  p95_duration: number;
  max_duration: number;
  cpu_time: number;
  /** 8 KB page counts, not bytes — use read_bytes for a size. */
  logical_reads: number;
  /** Pages fetched from disk — already among logical_reads, not in addition. */
  physical_reads: number;
  /** logical_reads × 8 KB. */
  read_bytes: number;
  writes: number;
  row_count: number;
  /** Events SQL Server raised that the capture never read; every figure undercounts by them. */
  lost?: number;
  /** Re-runs of a statement prepared before the capture that a type/table filter could not place. */
  unresolved?: number;
}

const SUMMARY_REQUIRED = [
  "events",
  "window",
  "duration",
  "avg_duration",
  "p95_duration",
  "max_duration",
  "cpu_time",
  "logical_reads",
  "physical_reads",
  "read_bytes",
  "writes",
  "row_count",
] as const;

const SUMMARY_OPTIONAL = ["errors", "nested", "lost", "unresolved"] as const;

/** parseSqlTraceSummary checks an `xetrace.Summary` JSON value, throwing on the first field that breaks it. */
export function parseSqlTraceSummary(value: unknown): SqlTraceReport {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(
      `SQL trace summary must be an object, got ${JSON.stringify(value)}`,
    );
  }
  const record = value as Record<string, unknown>;
  for (const field of SUMMARY_REQUIRED) {
    if (typeof record[field] !== "number") {
      throw new Error(
        `SQL trace summary ${field} must be a number, got ${JSON.stringify(record[field])}`,
      );
    }
  }
  for (const field of SUMMARY_OPTIONAL) {
    if (record[field] !== undefined && typeof record[field] !== "number") {
      throw new Error(
        `SQL trace summary ${field} must be a number, got ${JSON.stringify(record[field])}`,
      );
    }
  }
  return record as unknown as SqlTraceReport;
}

function requiredNumber(row: Record<string, unknown>, name: string): number {
  const value = row[name];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(
      `SQL trace row ${name} must be a number, got ${JSON.stringify(value)}`,
    );
  }
  return value;
}

function requiredString(row: Record<string, unknown>, name: string): string {
  const value = row[name];
  if (typeof value !== "string")
    throw new Error(
      `SQL trace row ${name} must be a string, got ${JSON.stringify(value)}`,
    );
  return value;
}

/** sqlEventFromTraceResult maps one stored SQLXEventRow onto the SQL detail shape, field by field. */
export function sqlEventFromTraceResult(
  row: Record<string, unknown>,
): SqlServerEvent {
  return {
    name: requiredString(row, "name"),
    timestamp: requiredString(row, "timestamp"),
    duration: requiredNumber(row, "durationMs") * 1e6,
    cpu_time: requiredNumber(row, "cpuMs") * 1e6,
    logical_reads: requiredNumber(row, "logicalReads"),
    physical_reads: requiredNumber(row, "physicalReads"),
    writes: requiredNumber(row, "writes"),
    row_count: requiredNumber(row, "rowCount"),
    database_name: requiredString(row, "database"),
    client_app_name: requiredString(row, "clientApp"),
    client_hostname: requiredString(row, "clientHost"),
    username: requiredString(row, "username"),
    session_id: requiredNumber(row, "sessionId"),
    raw_statement: requiredString(row, "rawStatement"),
    statement: requiredString(row, "sql"),
    statement_type: requiredString(row, "statementType"),
    tables: Array.isArray(row.tables) ? row.tables.map(String) : [],
    error_number: requiredNumber(row, "errorNumber"),
    error_message: requiredString(row, "errorMessage"),
    object_name: requiredString(row, "objectName"),
    object_type: requiredString(row, "objectType"),
    additional_fields:
      row.additionalFields && typeof row.additionalFields === "object"
        ? (row.additionalFields as Record<string, unknown>)
        : undefined,
  };
}

export function sqlTraceTime(timestamp: string) {
  return new Date(timestamp)
    .toISOString()
    .replace("T", " ")
    .replace("Z", " UTC");
}

const primary = new Set([
  "filter.sql",
  "filter.statementType",
  "filter.durationMs",
  "filter.logicalReads",
  "timeRange",
]);
export const sqlTraceTable = {
  paginationMode: "infinite",
  columnLayout: {
    timestamp: { label: "Time (UTC)", minWidth: 94 },
    name: { minWidth: 90 },
    sql: { label: "SQL statement", minWidth: 240, grow: true },
    durationMs: { minWidth: 92 },
    cpuMs: { minWidth: 72 },
    logicalReads: { minWidth: 78 },
  },
  initialValues: { limit: "100" },
  hiddenColumns: [
    "seq",
    "rawStatement",
    "additionalFields",
    "deadlock",
    "activityId",
    "activitySeq",
    "children",
    "statementType",
    "tables",
    "database",
    "username",
    "sessionId",
    "physicalReads",
    "writes",
    "rowCount",
  ],
  filterPre: [
    (filter) =>
      primary.has(filter.key) ? filter : { ...filter, placement: "overflow" },
  ],
  cellRenderers: {
    timestamp: (value) => sqlTraceTime(String(value)).slice(11, 19),
  },
} satisfies Partial<OperationCatalogProps>;
