import { describe, expect, it } from "vitest";
import { formatUnit } from "../lib/format";
import { assignAxes, latestOf, latestReading, seriesHasGap } from "./TimeseriesPanel.axes";
import { mergeSeries, resolveBreakdown, resolveSeries } from "./TimeseriesPanel.model";
import { formatReading } from "./TimeseriesPanel.readout";

describe("resolveSeries", () => {
  it("normalises a single url into a one-element series", () => {
    const resolved = resolveSeries({ url: "/api/v1/metrics/sqlserver.cpu", title: "CPU" });
    expect(resolved).toHaveLength(1);
    expect(resolved[0].url).toBe("/api/v1/metrics/sqlserver.cpu");
    expect(resolved[0].transform).toBeUndefined();
  });

  it("joins baseUrl with each series id and assigns palette colors", () => {
    const resolved = resolveSeries({
      baseUrl: "/api/v1/metrics/",
      series: [{ id: "sqlserver.iops.read", label: "reads" }, { id: "sqlserver.iops.write" }],
      title: "IOPS",
    });
    expect(resolved.map((s) => s.url)).toEqual([
      "/api/v1/metrics/sqlserver.iops.read",
      "/api/v1/metrics/sqlserver.iops.write",
    ]);
    expect(resolved[0].label).toBe("reads");
    expect(resolved[1].label).toBe("sqlserver.iops.write");
    expect(resolved[0].color).not.toBe(resolved[1].color);
  });

  it("carries each series' instantaneous current value through", () => {
    const resolved = resolveSeries({
      baseUrl: "/m/",
      series: [{ id: "eden", current: 100 }, { id: "old" }],
      title: "Heap",
    });
    expect(resolved[0].current).toBe(100);
    expect(resolved[1].current).toBeUndefined();
  });

  it("resolves unit per-series, falling back to the panel default", () => {
    const resolved = resolveSeries({
      baseUrl: "/m/",
      unit: "short",
      series: [{ id: "process", unit: "percent" }, { id: "load" }],
      title: "CPU",
    });
    expect(resolved[0].unit).toBe("percent"); // series override
    expect(resolved[1].unit).toBe("short"); // panel default
  });

  it("leaves unit undefined when neither series nor panel sets one", () => {
    const resolved = resolveSeries({ url: "/m/x", title: "X" });
    expect(resolved[0].unit).toBeUndefined();
  });
});

describe("mergeSeries", () => {
  const series = resolveSeries({
    baseUrl: "/m/",
    series: [
      { id: "read", label: "reads" },
      { id: "write", label: "writes", transform: (v) => -v },
    ],
    title: "IOPS",
  });

  it("merges by timestamp and negates the mirrored series", () => {
    const rows = mergeSeries(series, [
      [
        { at: "2026-06-02T00:00:00Z", value: 3 },
        { at: "2026-06-02T00:00:05Z", value: 4 },
      ],
      [
        { at: "2026-06-02T00:00:00Z", value: 2 },
        { at: "2026-06-02T00:00:05Z", value: 5 },
      ],
    ]);

    expect(rows).toEqual([
      { at: "2026-06-02T00:00:00Z", read: 3, write: -2 },
      { at: "2026-06-02T00:00:05Z", read: 4, write: -5 },
    ]);
  });

  it("sorts rows ascending and leaves gaps for missing values", () => {
    const rows = mergeSeries(series, [
      [{ at: "2026-06-02T00:00:05Z", value: 4 }],
      [{ at: "2026-06-02T00:00:00Z", value: 2 }],
    ]);

    expect(rows.map((r) => r.at)).toEqual(["2026-06-02T00:00:00Z", "2026-06-02T00:00:05Z"]);
    expect(rows[0].read).toBeUndefined();
    expect(rows[0].write).toBe(-2);
    expect(rows[1].read).toBe(4);
    expect(rows[1].write).toBeUndefined();
  });
});

describe("resolveBreakdown", () => {
  const series = resolveSeries({
    baseUrl: "/m/",
    unit: "bytes",
    series: [
      { id: "eden", label: "Eden", color: "bg-emerald-500", current: 30 },
      { id: "old", label: "Old", color: "bg-rose-500", current: 10 },
    ],
    title: "Heap",
  });

  it("uses an explicit total as the percentage denominator", () => {
    const { items, total } = resolveBreakdown(series, [], 100);
    expect(total).toBe(100);
    expect(items.map((i) => i.percent)).toEqual([30, 10]);
    expect(items.map((i) => i.value)).toEqual([30, 10]);
  });

  it("defaults total to the sum of current values", () => {
    const { items, total } = resolveBreakdown(series, []);
    expect(total).toBe(40);
    expect(items.map((i) => i.percent)).toEqual([75, 25]);
  });

  it("falls back to the latest polled point when a series has no current value", () => {
    const polled = resolveSeries({
      baseUrl: "/m/",
      series: [{ id: "eden", label: "Eden" }],
      title: "Heap",
    });
    const { items } = resolveBreakdown(polled, [
      { at: "2026-06-02T00:00:00Z", eden: 5 },
      { at: "2026-06-02T00:00:05Z", eden: 12 },
    ]);
    expect(items[0].value).toBe(12);
  });

  it("reports no data, not 0, when the latest polled sample is a gap, and leaves it out of the total", () => {
    const polled = resolveSeries({
      baseUrl: "/m/",
      series: [{ id: "eden", label: "Eden" }, { id: "old", label: "Old" }],
      title: "Heap",
    });
    const { items, total } = resolveBreakdown(polled, [
      { at: "2026-06-02T00:00:00Z", eden: 5, old: 10 },
      { at: "2026-06-02T00:00:05Z", eden: null, old: 30 },
    ]);
    expect(items.map((i) => [i.value, i.percent])).toEqual([[null, 0], [30, 100]]);
    expect(total).toBe(30);
  });

  it("still takes an explicit current value over a gap, and 0 for a series that never reported", () => {
    const mixed = resolveSeries({
      baseUrl: "/m/",
      series: [{ id: "eden", current: 7 }, { id: "old" }],
      title: "Heap",
    });
    const { items } = resolveBreakdown(mixed, [{ at: "2026-06-02T00:00:00Z", eden: null }]);
    expect(items.map((i) => i.value)).toEqual([7, 0]);
  });

  it("yields zero percentages when the denominator is zero", () => {
    const empty = resolveSeries({
      baseUrl: "/m/",
      series: [{ id: "eden", current: 0 }, { id: "old", current: 0 }],
      title: "Heap",
    });
    const { items, total } = resolveBreakdown(empty, []);
    expect(total).toBe(0);
    expect(items.map((i) => i.percent)).toEqual([0, 0]);
  });
});

describe("assignAxes", () => {
  const mk = (defs: { id: string; unit?: string }[]) =>
    resolveSeries({ baseUrl: "/m/", series: defs, title: "T" });

  it("uses a single left axis when all series share one unit", () => {
    const { axes, axisOfKey } = assignAxes(mk([{ id: "a", unit: "percent" }, { id: "b", unit: "percent" }]));
    expect(axes.map((a) => a.orientation)).toEqual(["left"]);
    expect(axes[0].unit).toBe("percent");
    expect(axisOfKey.get("a")).toBe("left");
    expect(axisOfKey.get("b")).toBe("left");
  });

  it("assigns the first distinct unit left and the second right, in series order", () => {
    const { axes, axisOfKey } = assignAxes(mk([{ id: "a", unit: "percent" }, { id: "b", unit: "bytes" }]));
    expect(axes.map((a) => [a.orientation, a.unit])).toEqual([
      ["left", "percent"],
      ["right", "bytes"],
    ]);
    expect(axisOfKey.get("a")).toBe("left");
    expect(axisOfKey.get("b")).toBe("right");
  });

  it("keeps each unit's series on the same axis regardless of interleaving", () => {
    const { axisOfKey } = assignAxes(
      mk([{ id: "a", unit: "percent" }, { id: "b", unit: "bytes" }, { id: "c", unit: "percent" }]),
    );
    expect(axisOfKey.get("c")).toBe("left");
  });

  it("piles a third distinct unit onto the right axis without adding a third axis", () => {
    const { axes, axisOfKey } = assignAxes(
      mk([{ id: "a", unit: "percent" }, { id: "b", unit: "bytes" }, { id: "c", unit: "ms" }]),
    );
    expect(axes).toHaveLength(2);
    expect(axisOfKey.get("c")).toBe("right");
  });

  it("treats an undefined unit as its own bucket and still assigns it an axis", () => {
    const { axes, axisOfKey } = assignAxes(mk([{ id: "a" }, { id: "b", unit: "bytes" }]));
    expect(axes[0].unit).toBeUndefined();
    expect(axisOfKey.get("a")).toBe("left");
    expect(axisOfKey.get("b")).toBe("right");
  });
});

describe("latestOf", () => {
  it("returns the last numeric value for a key, skipping rows that lack the key", () => {
    expect(latestOf([{ at: "t1", a: 5 }, { at: "t2" }, { at: "t3", a: 9 }], "a")).toBe(9);
  });

  it("returns undefined when no numeric value exists", () => {
    expect(latestOf([{ at: "t1" }], "a")).toBeUndefined();
  });

  it("does not present an earlier value as current when the latest sample is a gap", () => {
    expect(latestOf([{ at: "t1", a: 25 }, { at: "t2", a: null }], "a")).toBeUndefined();
  });
});

describe("latestReading", () => {
  it("is the number of the newest sample", () => {
    expect(latestReading([{ at: "t1", a: null }, { at: "t2", a: 7 }], "a")).toBe(7);
  });

  it("is null when the newest sample is a gap, however many numbers precede it", () => {
    expect(latestReading([{ at: "t1", a: 25 }, { at: "t2", a: 30 }, { at: "t3", a: null }], "a")).toBeNull();
  });

  it("skips newer rows that belong to other series only", () => {
    expect(latestReading([{ at: "t1", a: null }, { at: "t2", b: 1 }], "a")).toBeNull();
    expect(latestReading([{ at: "t1", a: 4 }, { at: "t2", b: 1 }], "a")).toBe(4);
  });

  it("is undefined when the series never reported", () => {
    expect(latestReading([{ at: "t1", b: 1 }], "a")).toBeUndefined();
  });
});

describe("seriesHasGap", () => {
  const rows = [
    { at: "t1", a: 1, b: 2 },
    { at: "t2", a: null },
    { at: "t3", a: 3 },
  ];

  it("is true only for the series that carries an explicit null", () => {
    expect(seriesHasGap(rows, "a")).toBe(true);
    expect(seriesHasGap(rows, "b")).toBe(false);
  });

  it("does not treat a row that merely lacks the key as a gap", () => {
    expect(seriesHasGap([{ at: "t1", a: 1 }, { at: "t2" }, { at: "t3", a: 3 }], "a")).toBe(false);
  });
});

describe("mergeSeries with missing samples", () => {
  const series = resolveSeries({
    baseUrl: "/m/",
    series: [{ id: "cpu", label: "CPU" }, { id: "write", label: "writes", transform: (v) => -v }],
    title: "T",
  });

  it("keeps a null point as an explicit null so recharts can break the line", () => {
    const rows = mergeSeries(series, [
      [
        { at: "2026-06-02T00:00:00Z", value: 25 },
        { at: "2026-06-02T00:00:05Z", value: null },
        { at: "2026-06-02T00:00:10Z", value: 31 },
      ],
      [],
    ]);
    expect(rows).toEqual([
      { at: "2026-06-02T00:00:00Z", cpu: 25 },
      { at: "2026-06-02T00:00:05Z", cpu: null },
      { at: "2026-06-02T00:00:10Z", cpu: 31 },
    ]);
  });

  it("does not run the transform on a null, so a mirrored gap stays null rather than -0", () => {
    const rows = mergeSeries(series, [
      [],
      [
        { at: "2026-06-02T00:00:00Z", value: 2 },
        { at: "2026-06-02T00:00:05Z", value: null },
      ],
    ]);
    expect(rows).toEqual([
      { at: "2026-06-02T00:00:00Z", write: -2 },
      { at: "2026-06-02T00:00:05Z", write: null },
    ]);
  });
});

describe("formatReading", () => {
  it("reads 'no data' for a gap", () => {
    expect(formatReading(null, "percent")).toBe("no data");
  });

  it("formats a number with the unit, as a magnitude", () => {
    expect(formatReading(-25, "percent")).toBe(formatUnit(25, "percent"));
    expect(formatReading(25, "percent")).toBe("25%");
  });
});
