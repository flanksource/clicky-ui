import { describe, expect, it } from "vitest";
import {
  formatServerTimingDuration,
  parseServerTiming,
  serverTimingCounterSummary,
  serverTimingMetricLabel,
  sumServerTiming,
} from "./server-timing";

describe("server timing", () => {
  it("parses phases and diagnostic counters from a Server-Timing header", () => {
    expect(
      parseServerTiming(
        'total;dur=120.5, command;dur=95.2, format;dur=4.1, sql;dur=18.6;desc="queries=2 rows_returned=501", redis;dur=1.2;desc="ops=3 hits=2 misses=1 errors=0"',
      ),
    ).toEqual([
      { name: "total", duration: 120.5, counters: {} },
      { name: "command", duration: 95.2, counters: {} },
      { name: "format", duration: 4.1, counters: {} },
      {
        name: "sql",
        duration: 18.6,
        description: "queries=2 rows_returned=501",
        counters: { queries: 2, rows_returned: 501 },
      },
      {
        name: "redis",
        duration: 1.2,
        description: "ops=3 hits=2 misses=1 errors=0",
        counters: { ops: 3, hits: 2, misses: 1, errors: 0 },
      },
    ]);
  });

  it("does not split delimiters inside quoted descriptions", () => {
    expect(parseServerTiming('lookup;dur=2.5;desc="Custom, cached; phase"')).toEqual([
      {
        name: "lookup",
        duration: 2.5,
        description: "Custom, cached; phase",
        counters: {},
      },
    ]);
  });

  it("keeps the first instance of a duplicated dur/desc parameter", () => {
    expect(
      parseServerTiming('sql;dur=18.6;desc="first";dur=99;desc="second"'),
    ).toEqual([
      { name: "sql", duration: 18.6, description: "first", counters: {} },
    ]);
  });

  it("formats durations, metric labels, and counter summaries", () => {
    expect(formatServerTimingDuration(3.25)).toBe("3.3 ms");
    expect(formatServerTimingDuration(125)).toBe("125 ms");
    expect(formatServerTimingDuration(12035.3)).toBe("12.0 s");
    expect(serverTimingMetricLabel({ name: "format", duration: 1, counters: {} })).toBe(
      "Format response",
    );
    expect(
      serverTimingMetricLabel({
        name: "lookup",
        duration: 1,
        description: "Session lookup",
        counters: {},
      }),
    ).toBe("Session lookup");
    expect(
      serverTimingCounterSummary({
        name: "redis",
        duration: 1,
        counters: { ops: 1, hits: 1, misses: 0, errors: 0 },
      }),
    ).toBe("1 operation · 1 hit · 0 misses · 0 errors");
  });

  it("returns no metrics for an absent header", () => {
    expect(parseServerTiming(undefined)).toEqual([]);
    expect(parseServerTiming(null)).toEqual([]);
    expect(parseServerTiming("")).toEqual([]);
  });

  it("labels the request work around a cache hit", () => {
    const metrics = parseServerTiming("request.setup;dur=0.01, cache.lookup;dur=0.01, cache.access;dur=0.02, query.parse;dur=1.02, query.evaluate;dur=0.3, response.encode;dur=0.05");
    expect(metrics.map(serverTimingMetricLabel)).toEqual([
      "Request setup", "Look up cache key", "Resolve access", "Parse query", "Evaluate query", "Encode JSON response",
    ]);
  });

  it("sums the timing of several requests by metric, in first-seen order", () => {
    const first = parseServerTiming('total;dur=120, provider;dur=100;desc="rows=50"');
    const second = parseServerTiming('provider;dur=40;desc="rows=20", total;dur=60, format;dur=5');
    expect(sumServerTiming([first, second])).toEqual([
      { name: "total", duration: 180, counters: {} },
      { name: "provider", duration: 140, description: "rows=50", counters: { rows: 70 } },
      { name: "format", duration: 5, counters: {} },
    ]);
    expect(sumServerTiming([])).toEqual([]);
  });
});
