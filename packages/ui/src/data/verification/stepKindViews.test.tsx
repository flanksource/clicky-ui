import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { StepQuerySection } from "./stepKindViews";
import { readQuery, type StepQuery } from "./stepKind";

const TEMPLATE = "SELECT 1";
const SQL_SERVER_SPID = 57;
const POSTGRES_PID = 4121;
const MYSQL_CONNECTION = 88;
const CLICKHOUSE_QUERY_ID = "3f6a-query";
const SERVER = "db01";
const SAMPLE_ELAPSED_MS = 12_500;
const SAMPLE_CPU_MS = 9_000;
const BLOCKER = 61;
const WAIT_RESOURCE = "KEY: 5:72057594038779904 (8194443284a0)";
const ERROR = "sql server login lacks VIEW SERVER STATE";

const OPENSEARCH_QUERY_ID = "commons-db-query-9f1c2d3e-4a5b-6c7d-8e9f-0a1b2c3d4e5f";
const ZERO_TIME = "0001-01-01T00:00:00Z";

const searchSample = (overrides: Record<string, unknown> = {}) => ({
  sampledAt: "2026-11-09T10:00:10Z", engine: "opensearch", state: "running", queryId: OPENSEARCH_QUERY_ID,
  taskId: "nodeA:4121", node: "nodeA", action: "indices:data/read/search", cancellable: true, cancelled: false,
  startedAt: "2026-11-09T10:00:00Z", elapsedMs: 10_000, cpuMs: 2_500, memoryBytes: 4 * 1024 * 1024,
  cluster: "search-prod", status: "green", activeShardsPercent: 100, unassignedShards: 0, relocatingShards: 0, pendingTasks: 0,
  heapPercent: 62, cpuPercent: 35, searchActive: 3, searchQueue: 5, searchRejected: 0,
  pages: 3, rowsRead: 3_000, totalHits: 12_000, totalRelation: "eq", percentComplete: 25, ...overrides,
});

const openSearchSession = { engine: "opensearch", queryId: OPENSEARCH_QUERY_ID, server: "search-prod", database: "logs-2026" };
const progress = () => diagnose()?.querySelector<HTMLElement>("[data-query-progress]") ?? null;
const progressBar = () => progress()?.querySelector<HTMLElement>("[role='progressbar']") ?? null;

const sample = (overrides: Record<string, unknown> = {}) => ({
  sampledAt: "2026-11-09T10:00:10Z", engine: "sqlserver", database: "app", sessionId: SQL_SERVER_SPID, requestId: 0,
  blockedBy: 0, blocked: false, user: "reporter", application: "gavel", clientHost: "laptop", state: "running", command: "SELECT",
  waitType: "", waitResource: "", waitMs: 0, startedAt: "2026-11-09T10:00:00Z", transactionStartedAt: ZERO_TIME,
  elapsedMs: SAMPLE_ELAPSED_MS, transactionMs: 0, cpuMs: SAMPLE_CPU_MS, logicalReads: 120_000, reads: 300, writes: 12,
  memoryBytes: 8 * 1024 * 1024, openTransactions: 0, queryId: "", sql: "SELECT 1", ...overrides,
});

function queryOf(record: Record<string, unknown>): StepQuery {
  const result = readQuery({ query: { template: TEMPLATE, ...record } });
  if (result.kind !== "query") throw new Error(`expected a query, got ${JSON.stringify(result)}`);
  return result.query;
}

const section = () => document.querySelector<HTMLElement>("[data-step-section='query']")!;
const sessionBadge = () => section().querySelector<HTMLElement>("[data-query-session]");
const diagnose = () => section().querySelector<HTMLElement>("[data-query-diagnose]");
const tile = (label: string) => diagnose()?.querySelector<HTMLElement>(`[data-metric='${label}']`) ?? null;

describe("a query step's server session badge", () => {
  const cases: [string, Record<string, unknown>, string][] = [
    ["sqlserver", { engine: "sqlserver", sessionId: SQL_SERVER_SPID }, `spid ${SQL_SERVER_SPID}`],
    ["postgres", { engine: "postgres", sessionId: POSTGRES_PID }, `pid ${POSTGRES_PID}`],
    ["mysql", { engine: "mysql", sessionId: MYSQL_CONNECTION }, `conn ${MYSQL_CONNECTION}`],
    ["clickhouse", { engine: "clickhouse", sessionId: 0, queryId: CLICKHOUSE_QUERY_ID }, `query ${CLICKHOUSE_QUERY_ID}`],
  ];

  it.each(cases)("labels a %s session by its own id kind", (_engine, session, text) => {
    render(<StepQuerySection query={queryOf({ connection: { name: "lab", type: "sql" }, session })} />);
    expect(sessionBadge()).toHaveTextContent(text);
  });

  it("names the server beside the session badge, within the connection row", () => {
    render(<StepQuerySection query={queryOf({ connection: { name: "lab", type: "sql" }, session: { engine: "sqlserver", sessionId: SQL_SERVER_SPID, server: SERVER } })} />);
    const row = section().querySelector<HTMLElement>("[data-query-connection]")!;
    expect(row).toContainElement(sessionBadge());
    expect(row.querySelector("[data-query-target='server']")).toHaveTextContent(SERVER);
  });

  it("labels an opensearch session by its shortened query id, keeping the full id as the badge title", () => {
    render(<StepQuerySection query={queryOf({ connection: { name: "logs", type: "opensearch" }, session: { engine: "opensearch", queryId: OPENSEARCH_QUERY_ID, server: "search-prod", database: "logs-2026" } })} />);
    expect(sessionBadge()).toHaveTextContent(`search ${OPENSEARCH_QUERY_ID.slice("commons-db-query-".length, "commons-db-query-".length + 8)}`);
    expect(sessionBadge()).toHaveAttribute("title", OPENSEARCH_QUERY_ID);
    expect(section().querySelector("[data-query-target='server']")).toHaveTextContent("search-prod");
  });

  it("shows no session badge when the step recorded no session", () => {
    render(<StepQuerySection query={queryOf({ connection: { name: "lab", type: "sqlite" } })} />);
    expect(sessionBadge()).toBeNull();
    expect(diagnose()).toBeNull();
  });
});

describe("a query step's diagnose block", () => {
  const sqlServer = { engine: "sqlserver", sessionId: SQL_SERVER_SPID };

  it("shows the latest sqlserver sample as metric tiles, with CPU, reads, writes and memory", () => {
    const latest = sample({ sampledAt: "2026-11-09T10:00:12Z", cpuMs: SAMPLE_CPU_MS, waitType: "LCK_M_S", waitResource: WAIT_RESOURCE, waitMs: 2_000, blockedBy: BLOCKER, blocked: true });
    render(<StepQuerySection query={queryOf({ session: sqlServer, diagnose: [sample({ cpuMs: 1_000 }), latest] })} />);
    const shown = [...diagnose()!.querySelectorAll("[data-metric]")].map((el) => el.getAttribute("data-metric"));
    expect(shown).toEqual(["State", "Elapsed", "CPU", "Logical reads", "Reads", "Writes", "Memory", "Wait", "Blocked by"]);
    expect(tile("CPU")).toHaveTextContent("9.0s");
    expect(tile("Elapsed")).toHaveTextContent("12.5s");
    expect(tile("Memory")).toHaveTextContent("8 MB");
    expect(tile("Wait")).toHaveTextContent("LCK_M_S");
    expect(tile("Blocked by")).toHaveTextContent(String(BLOCKER));
    expect(diagnose()!.querySelector("[data-query-diagnose-wait-resource]")).toHaveTextContent(WAIT_RESOURCE);
  });

  it("omits Blocked by when the session is not blocked", () => {
    render(<StepQuerySection query={queryOf({ session: sqlServer, diagnose: [sample()] })} />);
    expect(tile("Blocked by")).toBeNull();
    expect(tile("CPU")).not.toBeNull();
  });

  it("hides the metrics postgres never reports (CPU, reads, writes, memory)", () => {
    const pg = sample({ engine: "postgres", sessionId: POSTGRES_PID, cpuMs: 0, logicalReads: 0, reads: 0, writes: 0, memoryBytes: 0, waitType: "Timeout", state: "active" });
    render(<StepQuerySection query={queryOf({ session: { engine: "postgres", sessionId: POSTGRES_PID }, diagnose: [pg] })} />);
    const shown = [...diagnose()!.querySelectorAll("[data-metric]")].map((el) => el.getAttribute("data-metric"));
    expect(shown).toEqual(["State", "Elapsed", "Wait"]);
    expect(tile("State")).toHaveTextContent("active");
    expect(diagnose()!.querySelector("[data-query-spark]")).toBeNull();
  });

  it("counts the samples, including the older ones dropped, and sparkles CPU and logical reads across them", () => {
    const samples = [1, 2, 3].map((n) => sample({ sampledAt: `2026-11-09T10:00:0${n}Z`, cpuMs: n * 1_000, logicalReads: n * 10 }));
    render(<StepQuerySection query={queryOf({ session: sqlServer, diagnose: samples, diagnoseDropped: 7 })} />);
    expect(diagnose()!.querySelector("[data-query-diagnose-count]")).toHaveTextContent("3 samples · 7 older dropped");
    expect([...diagnose()!.querySelectorAll("[data-query-spark]")].map((el) => el.getAttribute("data-query-spark"))).toEqual(["cpu", "logicalReads"]);
  });

  it("renders the diagnose error as a warning line, with no tiles when no sample arrived", () => {
    render(<StepQuerySection query={queryOf({ session: sqlServer, diagnoseError: ERROR })} />);
    expect(diagnose()!.querySelector("[data-query-diagnose-error]")).toHaveTextContent(ERROR);
    expect(diagnose()!.querySelectorAll("[data-metric]")).toHaveLength(0);
  });

  it("shows no progress bar for a SQL Server sample that reports no percent complete", () => {
    render(<StepQuerySection query={queryOf({ session: sqlServer, diagnose: [sample()] })} />);
    expect(progress()).toBeNull();
  });

  it("shows a SQL Server sample's percent complete as a determinate bar with the estimated time remaining", () => {
    render(<StepQuerySection query={queryOf({ session: sqlServer, diagnose: [sample({ percentComplete: 42.5, estimatedRemainingMs: 90_000 })] })} />);
    expect(progressBar()).toHaveAttribute("aria-valuenow", "42.5");
    expect(progress()).toHaveTextContent("42.5% · 90.0s remaining");
  });
});

describe("an opensearch query step's diagnose block", () => {
  const rendered = (overrides: Record<string, unknown> = {}, extra: Record<string, unknown>[] = []) =>
    render(<StepQuerySection query={queryOf({ session: openSearchSession, diagnose: [...extra, searchSample(overrides)] })} />);
  const shown = () => [...diagnose()!.querySelectorAll("[data-metric]")].map((el) => el.getAttribute("data-metric"));

  it("shows the task, cluster and node tiles, and omits Rejected while nothing is rejected", () => {
    rendered();
    expect(shown()).toEqual(["State", "Elapsed", "CPU", "Memory", "Cluster", "Heap %", "Node CPU %", "Search queue"]);
    expect(tile("State")).toHaveTextContent("running");
    expect(tile("Elapsed")).toHaveTextContent("10.0s");
    expect(tile("CPU")).toHaveTextContent("2.5s");
    expect(tile("Memory")).toHaveTextContent("4 MB");
    expect(tile("Cluster")).toHaveTextContent("green");
    expect(tile("Heap %")).toHaveTextContent("62%");
    expect(tile("Node CPU %")).toHaveTextContent("35%");
    expect(tile("Search queue")).toHaveTextContent("5");
  });

  it("adds a Rejected tile only once searches have been rejected", () => {
    rendered({ searchRejected: 7 });
    expect(shown()).toContain("Rejected");
    expect(tile("Rejected")).toHaveTextContent("7");
    expect(tile("Rejected")!.querySelector("span.text-red-600")).not.toBeNull();
  });

  it.each([
    ["green", "text-green-600"],
    ["yellow", "text-yellow-600"],
    ["red", "text-red-600"],
  ])("tones the %s cluster status with %s", (status, toneClass) => {
    rendered({ status });
    expect(tile("Cluster")).toHaveTextContent(status);
    expect(tile("Cluster")!.querySelector(`span.${toneClass}`)).not.toBeNull();
  });

  it("shows a dash for the task metrics the cluster did not report between pages", () => {
    rendered({ state: "between pages", elapsedMs: undefined, cpuMs: undefined, memoryBytes: undefined, taskId: undefined });
    expect(tile("State")).toHaveTextContent("between pages");
    expect(tile("CPU")).toHaveTextContent("–");
    expect(tile("Memory")).toHaveTextContent("–");
    expect(tile("Elapsed")).toHaveTextContent("–");
  });

  it("sparkles heap and search queue across samples, not the SQL CPU and logical-reads trends", () => {
    rendered({}, [searchSample({ heapPercent: 50, searchQueue: 1 })]);
    expect([...diagnose()!.querySelectorAll("[data-query-spark]")].map((el) => el.getAttribute("data-query-spark"))).toEqual(["heapPercent", "searchQueue"]);
  });

  it("shows a determinate bar with rows read of total hits and the page count when the total is exact", () => {
    rendered({ rowsRead: 3_000, totalHits: 12_000, totalRelation: "eq", percentComplete: 25, pages: 3 });
    expect(progressBar()).toHaveAttribute("aria-valuenow", "25");
    expect(progress()).toHaveTextContent("3K / 12K · 3 pages");
  });

  it("shows an indeterminate bar with only the row count when the total is a lower bound", () => {
    rendered({ rowsRead: 10_000, totalHits: 10_000, totalRelation: "gte", percentComplete: undefined, pages: 1 });
    expect(progressBar()).not.toHaveAttribute("aria-valuenow");
    expect(progress()).toHaveTextContent("10K rows · 1 page");
    expect(progress()).not.toHaveTextContent("/");
  });

  it.each([
    { totalHits: undefined, totalRelation: undefined },
    { totalHits: 10_000, totalRelation: undefined },
    { totalHits: 10_000, totalRelation: "unknown" },
    { totalHits: 0, totalRelation: "eq" },
    { totalHits: -1, totalRelation: "eq" },
  ])("keeps progress indeterminate for $totalHits hits with relation $totalRelation", ({ totalHits, totalRelation }) => {
    rendered({ rowsRead: 800, totalHits, totalRelation, percentComplete: 8, pages: 2 });
    expect(progressBar()).not.toHaveAttribute("aria-valuenow");
    expect(progress()).toHaveTextContent("800 rows · 2 pages");
  });

  it("shows no progress bar before the first page has been read", () => {
    rendered({ rowsRead: undefined, totalHits: undefined, totalRelation: undefined, percentComplete: undefined, pages: undefined });
    expect(progress()).toBeNull();
  });
});
