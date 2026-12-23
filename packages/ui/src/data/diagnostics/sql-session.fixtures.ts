import type { SqlSessionDetailData, SqlSessionProcess } from "./sql-session";

export const sqlSessionProcess: SqlSessionProcess = {
  sessionId: 76,
  status: "suspended",
  login: "svc",
  host: "db-1",
  program: "job",
  database: "tenant_x",
  command: "SELECT",
  blockedBy: 12,
  waitType: "LCK_M_S",
  waitDuration: 2_000_000_000,
  duration: 3_000_000_000,
  cpuTime: 5_000_000,
  logicalReads: 42,
  lastBatch: "2026-12-22T01:05:00Z",
  sql: "SELECT *\nFROM AsPolicy",
  size: 24,
};

const GIB = 1024 ** 3;
const START = Date.parse("2026-12-22T01:10:00Z");

export type SqlSessionDetailOptions = {
  /** Seconds after the first fixture sample. */
  at?: number;
  userBytes?: number;
  internalBytes?: number;
  logUsedBytes?: number;
  rollback?: boolean;
  percentComplete?: number;
  estimatedRemainingMs?: number;
};

/** One server sample: tempdb and log figures at `at` seconds, one transaction in one database. */
export function sqlSessionDetail(options: SqlSessionDetailOptions = {}): SqlSessionDetailData {
  const { at = 0, userBytes = GIB, internalBytes = 0, logUsedBytes = 2 * GIB, rollback = false } = options;
  return {
    serverTime: new Date(START + at * 1000).toISOString(),
    sample: {
      sessionId: 76,
      state: rollback ? "rollback" : "running",
      command: rollback ? "KILLED/ROLLBACK" : "DELETE",
      waitType: "",
      elapsedMs: 3000 + at * 1000,
      openTransactions: 1,
      cpuMs: 2000 + at * 800,
      logicalReads: 1_000_000 + at * 50_000,
      sql: "DELETE FROM AsActivity",
      ...(options.percentComplete === undefined ? {} : { percentComplete: options.percentComplete }),
      ...(options.estimatedRemainingMs === undefined ? {} : { estimatedRemainingMs: options.estimatedRemainingMs }),
    },
    tempdb: { userObjectBytes: userBytes, internalObjectBytes: internalBytes, totalBytes: userBytes + internalBytes },
    transactions: [
      {
        transactionId: "9001",
        name: rollback ? "rollback" : "user_transaction",
        beganAt: new Date(START - 120_000).toISOString(),
        state: rollback ? "rolling back" : "active",
        database: "AsActivity",
        databaseState: "dirty",
        logRecords: 1000,
        logBytesUsed: logUsedBytes,
        logBytesReserved: 3 * GIB,
      },
    ],
    logs: [
      {
        database: "AsActivity",
        recoveryModel: "FULL",
        logReuseWait: "ACTIVE_TRANSACTION",
        logSizeBytes: 10 * GIB,
        logUsedBytes,
      },
    ],
    rollback,
  };
}
