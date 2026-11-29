import { describe, expect, it } from "vitest";
import {
  chooseTimestampFormat,
  formatDateTimeRelative,
  formatRelativeTime,
  formatTimestamp,
  parseTimestamp,
  resolveDateMath,
} from "./timestamp-format";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("chooseTimestampFormat", () => {
  it("picks relative when all values fall within a minute", () => {
    const t = new Date("2026-04-15T12:00:00Z");
    const values = [t, new Date(t.getTime() + 5 * SECOND), new Date(t.getTime() + 30 * SECOND)];
    expect(chooseTimestampFormat(values)).toBe("relative");
  });

  it("picks time when values are within the same calendar day", () => {
    const t = new Date("2026-04-15T01:00:00Z");
    const values = [t, new Date(t.getTime() + 6 * HOUR), new Date(t.getTime() + 18 * HOUR)];
    expect(chooseTimestampFormat(values)).toBe("time");
  });

  it("picks short when values span multiple days inside a year", () => {
    const t = new Date("2026-04-15T12:00:00Z");
    const values = [t, new Date(t.getTime() + 30 * DAY), new Date(t.getTime() + 90 * DAY)];
    expect(chooseTimestampFormat(values)).toBe("short");
  });

  it("picks iso when values span multiple years", () => {
    const t = new Date("2024-01-15T12:00:00Z");
    const values = [t, new Date(t.getTime() + 400 * DAY)];
    expect(chooseTimestampFormat(values)).toBe("iso");
  });

  it("falls back to iso for an empty list", () => {
    expect(chooseTimestampFormat([])).toBe("iso");
  });
});

describe("parseTimestamp", () => {
  it("parses ISO strings", () => {
    expect(parseTimestamp("2026-04-15T12:00:00Z")?.toISOString()).toBe("2026-04-15T12:00:00.000Z");
  });

  it("treats numbers below 1e12 as seconds", () => {
    expect(parseTimestamp(0)?.toISOString()).toBe("1970-01-01T00:00:00.000Z");
    expect(parseTimestamp(1_700_000_000)?.toISOString()).toBe("2023-11-14T22:13:20.000Z");
  });

  it("treats numbers >= 1e12 as milliseconds", () => {
    expect(parseTimestamp(1_700_000_000_000)?.toISOString()).toBe("2023-11-14T22:13:20.000Z");
  });

  // The same instant, 2026-04-21T02:59:59.379Z, as each epoch unit spells it.
  // A string-encoded epoch is what a JSON source (OpenSearch/Jaeger) hands back
  // for a 64-bit integer, so each unit must parse from text as well as a number.
  it.each([
    ["seconds", "1776740399", "2026-04-21T02:59:59.000Z"],
    ["milliseconds", "1776740399379", "2026-04-21T02:59:59.379Z"],
    ["microseconds", "1776740399379106", "2026-04-21T02:59:59.379Z"],
    ["nanoseconds", "1776740399379106000", "2026-04-21T02:59:59.379Z"],
  ])("parses an epoch string in %s by magnitude", (_unit, text, instant) => {
    expect(parseTimestamp(text)?.toISOString()).toBe(instant);
    expect(parseTimestamp(` ${text} `)?.toISOString()).toBe(instant);
  });

  it.each([
    ["microseconds", 1776740399379106, "2026-04-21T02:59:59.379Z"],
    ["nanoseconds", 1776740399379106000, "2026-04-21T02:59:59.379Z"],
  ])("parses a numeric epoch in %s instead of reading it as a far-future millisecond", (_unit, value, instant) => {
    expect(parseTimestamp(value)?.toISOString()).toBe(instant);
  });

  it("leaves short digit strings to the date parser, not the epoch reader", () => {
    expect(parseTimestamp("2026")?.getUTCFullYear()).toBe(2026);
  });

  it("returns null for an epoch string beyond the representable date range", () => {
    expect(parseTimestamp("9".repeat(30))).toBe(null);
  });

  it("returns null for unparseable input", () => {
    expect(parseTimestamp("not a date")).toBe(null);
    expect(parseTimestamp(null)).toBe(null);
    expect(parseTimestamp(undefined)).toBe(null);
    expect(parseTimestamp({})).toBe(null);
  });
});

describe("resolveDateMath", () => {
  const now = new Date("2026-04-15T12:00:00Z");

  it("resolves 'now' to the reference time", () => {
    expect(resolveDateMath("now", now)?.toISOString()).toBe("2026-04-15T12:00:00.000Z");
  });

  it("resolves now-Xm forms", () => {
    expect(resolveDateMath("now-15m", now)?.toISOString()).toBe("2026-04-15T11:45:00.000Z");
    expect(resolveDateMath("now-1h", now)?.toISOString()).toBe("2026-04-15T11:00:00.000Z");
    expect(resolveDateMath("now-24h", now)?.toISOString()).toBe("2026-04-14T12:00:00.000Z");
    expect(resolveDateMath("now-7d", now)?.toISOString()).toBe("2026-04-08T12:00:00.000Z");
    expect(resolveDateMath("now-2w", now)?.toISOString()).toBe("2026-04-01T12:00:00.000Z");
    expect(resolveDateMath("now-1M", now)?.toISOString()).toBe("2026-03-15T12:00:00.000Z");
    expect(resolveDateMath("now-1q", now)?.toISOString()).toBe("2026-01-15T12:00:00.000Z");
    expect(resolveDateMath("now-1y", now)?.toISOString()).toBe("2025-04-15T12:00:00.000Z");
  });

  it("resolves anchored this and last period forms", () => {
    expect(resolveDateMath("now/w", now)?.toISOString()).toBe("2026-04-13T00:00:00.000Z");
    expect(resolveDateMath("now/w+1w", now)?.toISOString()).toBe("2026-04-20T00:00:00.000Z");
    expect(resolveDateMath("now/M", now)?.toISOString()).toBe("2026-04-01T00:00:00.000Z");
    expect(resolveDateMath("now/M-1M", now)?.toISOString()).toBe("2026-03-01T00:00:00.000Z");
    expect(resolveDateMath("now/q", now)?.toISOString()).toBe("2026-04-01T00:00:00.000Z");
    expect(resolveDateMath("now/q+1q", now)?.toISOString()).toBe("2026-07-01T00:00:00.000Z");
    expect(resolveDateMath("now/y", now)?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(resolveDateMath("now/y-1y", now)?.toISOString()).toBe("2025-01-01T00:00:00.000Z");
  });

  it("resolves now+Xs forms", () => {
    expect(resolveDateMath("now+30s", now)?.toISOString()).toBe("2026-04-15T12:00:30.000Z");
  });

  it("falls back to absolute parsing for ISO strings", () => {
    expect(resolveDateMath("2026-04-15T11:00:00Z", now)?.toISOString()).toBe(
      "2026-04-15T11:00:00.000Z",
    );
  });

  it("returns null for empty / nonsense values", () => {
    expect(resolveDateMath("", now)).toBe(null);
    expect(resolveDateMath("now-", now)).toBe(null);
    expect(resolveDateMath("now-15z", now)).toBe(null);
  });
});

describe("formatTimestamp", () => {
  const t = new Date("2026-04-15T12:00:00Z");

  it("renders relative durations", () => {
    const now = new Date(t.getTime() + 30 * SECOND);
    expect(formatTimestamp(t, "relative", now)).toBe("30s ago");
  });

  it("renders future relative durations", () => {
    const now = new Date(t.getTime() - 5 * MINUTE);
    expect(formatTimestamp(t, "relative", now)).toBe("in 5m");
  });

  it("renders iso as YYYY-MM-DD HH:mm in local time", () => {
    expect(formatTimestamp(t, "iso")).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  });
});

describe("formatRelativeTime token style", () => {
  const t = new Date("2026-04-15T12:00:00Z");
  const WEEK = 7 * DAY;

  it.each([
    { elapsed: 0, token: "now" },
    { elapsed: 59 * SECOND, token: "now" },
    { elapsed: MINUTE, token: "1m" },
    { elapsed: 59 * MINUTE + 59 * SECOND, token: "59m" },
    { elapsed: 2 * HOUR + 40 * MINUTE, token: "2h" },
    { elapsed: 23 * HOUR + 59 * MINUTE, token: "23h" },
    { elapsed: 3 * DAY, token: "3d" },
    { elapsed: 6 * DAY + 23 * HOUR, token: "6d" },
    { elapsed: 4 * WEEK + 2 * DAY, token: "4w" },
    { elapsed: 400 * DAY, token: "1y" },
  ])("renders $token for an elapsed $elapsed ms", ({ elapsed, token }) => {
    expect(formatRelativeTime(t, new Date(t.getTime() + elapsed), { style: "token" })).toBe(token);
  });

  it("marks a future instant with the in prefix", () => {
    expect(formatRelativeTime(t, new Date(t.getTime() - 5 * MINUTE), { style: "token" })).toBe("in 5m");
  });
});

describe("formatDateTimeRelative", () => {
  const t = new Date("2026-04-15T12:00:00Z");

  it("appends a relative hint after the absolute date for parseable input", () => {
    const now = new Date(t.getTime() + 2 * HOUR);
    const result = formatDateTimeRelative(t, now);
    expect(result).toMatch(/\(2h ago\)$/);
    expect(result).toMatch(/2026/);
  });

  it("parses ISO strings and epoch numbers like parseTimestamp", () => {
    const now = new Date(t.getTime() + 30 * SECOND);
    expect(formatDateTimeRelative("2026-04-15T12:00:00Z", now)).toMatch(/\(30s ago\)$/);
    expect(formatDateTimeRelative(t.getTime(), now)).toMatch(/\(30s ago\)$/);
  });

  it("omits the relative hint when the value is 'just now'", () => {
    const result = formatDateTimeRelative(t, t);
    expect(result).not.toContain("(");
  });

  it("returns the raw string unchanged when it is not a date", () => {
    expect(formatDateTimeRelative("not-a-date")).toBe("not-a-date");
  });

  it("returns an empty string for nullish input", () => {
    expect(formatDateTimeRelative(null)).toBe("");
    expect(formatDateTimeRelative(undefined)).toBe("");
  });
});
