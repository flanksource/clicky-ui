import { describe, expect, it } from "vitest";
import { formatMs, latencyScaleMax } from "./latency";

describe("formatMs", () => {
  it.each([
    [45, "45ms"],
    [1000, "1s"],
    [1900, "1.9s"],
    [150_000, "2.5m"],
    [8 * 3_600_000, "8h"],
    [86_400_000, "1d"],
  ])("formats %dms as %s", (ms, expected) => {
    expect(formatMs(ms)).toBe(expected);
  });
});

describe("latencyScaleMax", () => {
  it.each([
    [45, 100],
    [100, 100],
    [210, 1000],
    [6400, 10_000],
    [45_000, 60_000],
    [86_400_000, 86_400_000],
  ])("ends the bar for an average of %dms at %dms", (avg, expected) => {
    expect(latencyScaleMax(avg)).toBe(expected);
  });

  it("throws for an average past one day", () => {
    expect(() => latencyScaleMax(86_400_001)).toThrow("exceeds the largest scale step (1d)");
  });
});
