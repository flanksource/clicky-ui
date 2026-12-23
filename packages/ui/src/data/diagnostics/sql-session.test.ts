import { describe, expect, it } from "vitest";
import { axisScale, formatSignedBytes, sessionDetailText, sessionStateRows, trackingRates, trackingSeries } from "./sql-session";
import { sqlSessionDetail, sqlSessionProcess } from "./sql-session.fixtures";

const GIB = 1024 ** 3;

describe("trackingRates", () => {
  it("has no rates until two samples span time", () => {
    expect(trackingRates([])).toEqual({ logUsedBytesPerMin: {} });
    expect(trackingRates([sqlSessionDetail()])).toEqual({ logUsedBytesPerMin: {} });
  });

  it("derives tempdb and per-database log growth per minute from the first and last sample", () => {
    const rates = trackingRates([
      sqlSessionDetail({ at: 0, userBytes: GIB, logUsedBytes: 2 * GIB }),
      sqlSessionDetail({ at: 15, userBytes: 2 * GIB, logUsedBytes: 2 * GIB }),
      sqlSessionDetail({ at: 30, userBytes: 3 * GIB, logUsedBytes: 3 * GIB }),
    ]);
    expect(rates).toEqual({ tempdbBytesPerMin: 4 * GIB, logUsedBytesPerMin: { AsActivity: 2 * GIB } });
  });

  it("reports a falling rate as negative", () => {
    const rates = trackingRates([
      sqlSessionDetail({ at: 0, logUsedBytes: 4 * GIB }),
      sqlSessionDetail({ at: 60, logUsedBytes: 3 * GIB }),
    ]);
    expect(rates.logUsedBytesPerMin).toEqual({ AsActivity: -GIB });
  });

  it("takes rollback time left from the server estimate when it reports one", () => {
    const rates = trackingRates([
      sqlSessionDetail({ at: 0, rollback: true, logUsedBytes: 4 * GIB, estimatedRemainingMs: 90_000 }),
      sqlSessionDetail({ at: 60, rollback: true, logUsedBytes: 3 * GIB, estimatedRemainingMs: 45_000 }),
    ]);
    expect(rates.rollback).toEqual({ remainingMs: 45_000, source: "server" });
  });

  it("estimates rollback time left from the falling log-used trend when the server gives none", () => {
    const rates = trackingRates([
      sqlSessionDetail({ at: 0, rollback: true, logUsedBytes: 4 * GIB }),
      sqlSessionDetail({ at: 60, rollback: true, logUsedBytes: 3 * GIB }),
    ]);
    expect(rates.rollback).toEqual({ remainingMs: 3 * 60_000, source: "trend" });
  });

  it("has no rollback estimate when log use is not falling, or the session is not rolling back", () => {
    const flat = [
      sqlSessionDetail({ at: 0, rollback: true }),
      sqlSessionDetail({ at: 60, rollback: true }),
    ];
    expect(trackingRates(flat).rollback).toBeUndefined();
    const notRolling = [sqlSessionDetail({ at: 0, logUsedBytes: 4 * GIB }), sqlSessionDetail({ at: 60, logUsedBytes: 3 * GIB })];
    expect(trackingRates(notRolling).rollback).toBeUndefined();
  });

  it("fails loudly on a malformed serverTime", () => {
    const bad = { ...sqlSessionDetail(), serverTime: "yesterday" };
    expect(() => trackingRates([bad, sqlSessionDetail({ at: 5 })])).toThrow(/serverTime/);
  });
});

describe("sessionDetailText", () => {
  it("lists session, blocker, every detail and the SQL", () => {
    expect(sessionDetailText(sqlSessionProcess)).toBe(
      [
        "Session: 76",
        "Blocked by: 12",
        "Login: svc",
        "Host: db-1",
        "Program: job",
        "Database: tenant_x",
        "SQL size: 24 B",
        "Last batch: 2026-12-22T01:05:00Z",
        "Status: suspended",
        "Command: SELECT",
        "Duration: 3.0s",
        "Wait: LCK_M_S (2.0s)",
        "CPU time: 5ms",
        "Logical reads: 42",
        "",
        "SELECT *\nFROM AsPolicy",
      ].join("\n"),
    );
  });

  it("writes a dash for an empty value and omits the blocker and SQL when absent", () => {
    const text = sessionDetailText({ ...sqlSessionProcess, blockedBy: 0, waitType: "", sql: "", program: "" });
    expect(text).toContain("Program: —");
    expect(text).toContain("Wait: —");
    expect(text).not.toContain("Blocked by");
    expect(text.endsWith("Logical reads: 42")).toBe(true);
  });

  it("adds the tracked tempdb, log and undo values between the details and the SQL", () => {
    const detail = sqlSessionDetail({ rollback: true, percentComplete: 40, userBytes: 2 * GIB, internalBytes: GIB });
    const text = sessionDetailText(sqlSessionProcess, detail, {
      tempdbBytesPerMin: GIB,
      logUsedBytesPerMin: { AsActivity: -GIB },
      rollback: { remainingMs: 120_000, source: "trend" },
    });
    const tracked = text.split("\n\n").slice(1, -1).join("\n\n");
    expect(tracked).toBe(
      [
        "TempDB: user 2 GB, internal 1 GB, total 3 GB, growth +1 GB/min",
        "Log AsActivity: transaction 9001 rolling back, used 2 GB of 3 GB reserved, file 2 GB of 10 GB, reuse wait ACTIVE_TRANSACTION, FULL, -1 GB/min",
        "Undo: 40.0% complete, about 2 min left (estimate from log use)",
      ].join("\n"),
    );
    expect(text.endsWith("SELECT *\nFROM AsPolicy")).toBe(true);
  });
});

describe("sessionStateRows", () => {
  it("takes every value from the sample once there is one, leaving null figures blank", () => {
    const { sample } = sqlSessionDetail({ at: 15 });
    expect(sessionStateRows(sqlSessionProcess, { ...sample, waitType: "WRITELOG", waitMs: 12, reads: null, writes: 7, memoryBytes: 8192 })).toEqual([
      ["Status", "running"],
      ["Command", "DELETE"],
      ["Duration", "18.0s"],
      ["Wait", "WRITELOG (12ms)"],
      ["CPU time", "14.0s"],
      ["Logical reads", "1750000"],
      ["Physical reads", ""],
      ["Writes", "7"],
      ["Memory", "8 KB"],
      ["Open transactions", "1"],
    ]);
  });
});

describe("trackingSeries", () => {
  it("lines up every figure with its sample, with null where a sample has none", () => {
    const first = sqlSessionDetail({ at: 0 });
    const second = sqlSessionDetail({ at: 15, userBytes: 2 * GIB, internalBytes: GIB });
    first.transactions = [];
    second.sample.cpuMs = null;
    expect(trackingSeries([first, second])).toEqual({
      times: [first.serverTime, second.serverTime],
      tempdb: [
        { label: "User objects", values: [GIB, 2 * GIB] },
        { label: "Internal objects", values: [0, GIB] },
      ],
      logUsed: [{ label: "AsActivity", values: [null, 2 * GIB] }],
      cpu: [{ label: "CPU time", values: [2000, null] }],
      logicalReads: [{ label: "Logical reads", values: [1_000_000, 1_750_000] }],
    });
  });
});

describe("axisScale", () => {
  it("scales to the largest unit the peak fills, keeping gaps and signs", () => {
    const { series, format } = axisScale("bytes", [{ label: "a", values: [-GIB / 2, null, 3 * GIB] }]);
    expect(series).toEqual([{ label: "a", values: [-0.5, null, 3] }]);
    expect(format(2.5)).toBe("2.5 GB");
    expect(axisScale("ms", [{ label: "a", values: [120_000] }]).format(2)).toBe("2 min");
    expect(axisScale("count", [{ label: "a", values: [1_500_000] }]).format(1.5)).toBe("1.5M");
    expect(axisScale("count", [{ label: "a", values: [null, 0] }]).format(1)).toBe("1");
  });
});

describe("formatSignedBytes", () => {
  it("keeps the sign of a negative tempdb counter instead of showing 0 B", () => {
    expect([formatSignedBytes(-9502720), formatSignedBytes(0), formatSignedBytes(178181505024)]).toEqual(["-9.1 MB", "0 B", "166 GB"]);
  });
});
