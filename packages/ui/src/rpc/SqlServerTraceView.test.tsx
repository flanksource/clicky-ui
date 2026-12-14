import { describe, expect, it } from "vitest";
import { sqlTraceTime, parseSqlTraceSummary } from "./sqlTrace";

describe("recorded SQL traces", () => {
  it("keeps milliseconds and normalizes offset timestamps in event dialogs", () => {
    expect(sqlTraceTime("2026-01-01T01:02:03.456789+02:00")).toBe(
      "2025-12-31 23:02:03.456 UTC",
    );
  });
  it("names a malformed report counter", () => {
    expect(() => parseSqlTraceSummary({ events: "some" })).toThrow(/events/);
  });
});
