import { describe, expect, it } from "vitest";
import * as dataEntry from "../../data";
import { resolveDateMath } from "./timestamp-format";

describe("data entry point", () => {
  const now = new Date("2026-04-15T12:00:00.000Z");

  it("re-exports the date-math resolver the timestamp cells use", () => {
    expect(dataEntry.resolveDateMath).toBe(resolveDateMath);
  });

  it.each([
    ["a relative offset", "now-1h", "2026-04-15T11:00:00.000Z"],
    ["an absolute instant with an offset", "2026-04-15T11:00:00+02:00", "2026-04-15T09:00:00.000Z"],
    ["the start of the week, anchored to UTC (a Monday)", "now/w", "2026-04-13T00:00:00.000Z"],
    ["the start of the month, anchored to UTC", "now/M", "2026-04-01T00:00:00.000Z"],
    ["the start of last week", "now/w-1w", "2026-04-06T00:00:00.000Z"],
  ])("resolves %s", (_name, expression, instant) => {
    expect(dataEntry.resolveDateMath(expression, now)?.toISOString()).toBe(instant);
  });

  it("does not support now/d: a host that offers it must resolve it itself", () => {
    expect(dataEntry.resolveDateMath("now/d", now)).toBeNull();
  });
});
