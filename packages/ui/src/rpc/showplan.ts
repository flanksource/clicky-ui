// Types mirroring internal/database.QueryPlan.
//
// ShowPlanXML is parsed SERVER-SIDE (internal/database/showplan_xml.go) and
// delivered as JSON — by `sql --show-plan` for an actual plan, and by the
// /sql-server/explain endpoint's `parsed` field for an estimated one. There is
// deliberately no parser here: a second implementation in TypeScript drifted
// from the Go one and silently dropped every IO counter.
//
// Keep these fields in sync with the `json:` tags in showplan_types.go.

export interface QueryPlan {
  query?: string;
  rawXml?: string;
  statements?: PlanStatement[];
  /** SET STATISTICS IO / TIME lines, when captured. */
  stats?: string[];
}

export interface PlanStatement {
  text?: string;
  type?: string;
  root?: PlanOperator;
  timeStats?: PlanTimeStats;
  memoryGrant?: PlanMemory;
  waits?: PlanWait[];
  statsUsed?: PlanStatsUsed[];
  missingIndexes?: MissingIndex[];
  warnings?: PlanWarning[];
  parameters?: PlanParameter[];
  degreeOfParallelism?: number;
  cachedPlanSizeKb?: number;
  compileTimeMs?: number;
  compileCpuMs?: number;
  optimizationLevel?: string;
  /** Set when the optimizer stopped searching early (TimeOut, GoodEnoughPlanFound). */
  earlyAbortReason?: string;
}

export interface PlanOperator {
  nodeId: number;
  physicalOp: string;
  logicalOp?: string;
  object?: string;
  predicate?: string;
  estimate: PlanEstimates;
  /** Absent on an estimated plan, which carries no runtime information. */
  actual?: PlanActuals;
  warnings?: PlanWarning[];
  children?: PlanOperator[];
}

export interface PlanEstimates {
  rows: number;
  rowsRead?: number;
  io?: number;
  cpu?: number;
  subtreeCost: number;
  avgRowSize?: number;
  tableCardinality?: number;
  parallel?: boolean;
}

/** Counts are summed across threads; elapsedMs is the max. See showplan_xml.go. */
export interface PlanActuals {
  rows: number;
  rowsRead?: number;
  executions?: number;
  /** Above `executions` means the seek expanded into several ranges per execution. */
  scans?: number;
  endOfScans?: number;
  logicalReads: number;
  physicalReads?: number;
  readAheads?: number;
  lobLogicalReads?: number;
  lobPhysicalReads?: number;
  lobReadAheads?: number;
  elapsedMs: number;
  cpuMs: number;
  threads?: number;
  executionMode?: string;
}

export interface PlanTimeStats {
  elapsedMs: number;
  cpuMs: number;
}

export interface PlanMemory {
  grantedKb?: number;
  requestedKb?: number;
  maxUsedKb?: number;
  grantWaitMs?: number;
}

export interface PlanWait {
  type: string;
  timeMs: number;
  count: number;
}

export interface PlanStatsUsed {
  statistics: string;
  table: string;
  lastUpdate?: string;
  modificationCount: number;
  samplingPercent: number;
}

export interface MissingIndex {
  database?: string;
  schema?: string;
  table: string;
  impact?: number;
  equalityColumns?: string[];
  inequalityColumns?: string[];
  includedColumns?: string[];
}

export interface PlanWarning {
  kind: string;
  detail?: string;
}

export interface PlanParameter {
  name: string;
  compiledValue?: string;
  runtimeValue?: string;
}

const ROW_ESTIMATE_DIVERGENCE = 10;

/** A wide estimate/actual gap is the usual reason a plan went wrong. */
export function rowsDiverge(op: PlanOperator): boolean {
  if (!op.actual) return false;
  const est = Math.max(op.estimate.rows, 1);
  const act = Math.max(op.actual.rows, 1);
  return act / est >= ROW_ESTIMATE_DIVERGENCE || est / act >= ROW_ESTIMATE_DIVERGENCE;
}

/** Logical reads including LOB — the operator's true IO. */
export function operatorReads(op: PlanOperator): number {
  if (!op.actual) return 0;
  return op.actual.logicalReads + (op.actual.lobLogicalReads ?? 0);
}

/** Whole-statement IO, which no single operator carries. */
export function totalLogicalReads(stmt: PlanStatement | undefined): number {
  if (!stmt?.root) return 0;
  let total = 0;
  walkOperators(stmt.root, (op) => {
    total += operatorReads(op);
  });
  return total;
}

export function walkOperators(op: PlanOperator, fn: (op: PlanOperator) => void): void {
  fn(op);
  for (const child of op.children ?? []) walkOperators(child, fn);
}

export function describeMissingIndex(mi: MissingIndex): string {
  const name = mi.schema ? `${mi.schema}.${mi.table}` : mi.table;
  const parts: string[] = [];
  if (mi.equalityColumns?.length) parts.push(`equality: ${mi.equalityColumns.join(", ")}`);
  if (mi.inequalityColumns?.length) parts.push(`inequality: ${mi.inequalityColumns.join(", ")}`);
  if (mi.includedColumns?.length) parts.push(`include: ${mi.includedColumns.join(", ")}`);
  const impact = mi.impact ? ` (impact ${mi.impact.toFixed(1)}%)` : "";
  return parts.length ? `${name}${impact} — ${parts.join("; ")}` : `${name}${impact}`;
}

export function describeWarning(w: PlanWarning): string {
  return w.detail ? `${w.kind} — ${w.detail}` : w.kind;
}
