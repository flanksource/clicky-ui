import { describe, expect, it } from "vitest";
import { mergeSeries, resolveSeries, type TimeseriesPoint } from "./TimeseriesPanel.model";
import { splitGapRuns } from "./TimeseriesPanel.segments";

const T = (n: number) => `2026-06-02T00:00:${String(n).padStart(2, "0")}Z`;
const points = (samples: [number, number | null][]): TimeseriesPoint[] => samples.map(([at, value]) => ({ at: T(at), value }));

function split(defs: { id: string; points: TimeseriesPoint[] }[]) {
  const series = resolveSeries({ baseUrl: "/m/", series: defs.map(({ id }) => ({ id })), title: "T" });
  return splitGapRuns(series, mergeSeries(series, defs.map((d) => d.points)));
}

/** What each plot would draw: its data key mapped to the timestamps (seconds) where its row has a number. */
const drawn = (result: ReturnType<typeof split>) =>
  Object.fromEntries(
    result.plots.map((p) => [
      p.dataKey,
      result.rows.filter((r) => typeof r[p.dataKey] === "number").map((r) => Number(r.at.slice(-3, -1))),
    ]),
  );

describe("splitGapRuns", () => {
  it("returns the rows and one whole-series plot per series when nothing has a gap", () => {
    const series = resolveSeries({ baseUrl: "/m/", series: [{ id: "a" }, { id: "b" }], title: "T" });
    const rows = mergeSeries(series, [points([[0, 1], [10, 2]]), points([[5, 3]])]);
    const result = splitGapRuns(series, rows);
    expect(result.rows).toBe(rows);
    expect(result.plots.map((p) => [p.dataKey, p.series.key, p.isolatedSample])).toEqual([
      ["a", "a", false],
      ["b", "b", false],
    ]);
  });

  it("splits at an explicit null but keeps bridging rows that only belong to another series", () => {
    // a samples at 0, 10 (null), 20, 30; b samples at 5, 15, 25 sit between them.
    const result = split([
      { id: "a", points: points([[0, 1], [10, null], [20, 3], [30, 4]]) },
      { id: "b", points: points([[5, 9], [15, 9], [25, 9]]) },
    ]);
    expect(drawn(result)).toEqual({ "a::run0": [0], "a::run1": [20, 30], b: [5, 15, 25] });
    // b's interleaved rows carry no a-run key, so the run 1 line (20 to 30) bridges the row at 25.
    expect(result.rows.find((r) => r.at === T(25))).toMatchObject({ b: 9 });
    expect(result.rows.find((r) => r.at === T(25))?.["a::run1"]).toBeUndefined();
  });

  it("does not let a run span the gap even though rows around the gap are interleaved", () => {
    const result = split([
      { id: "a", points: points([[0, 1], [10, null], [20, 3]]) },
      { id: "b", points: points([[5, 9], [15, 9]]) },
    ]);
    const gapRow = result.rows.find((r) => r.at === T(10))!;
    expect(gapRow.a).toBeNull();
    expect(gapRow["a::run0"]).toBeUndefined();
    expect(gapRow["a::run1"]).toBeUndefined();
  });

  it("keeps the series' own key, with its null, on the rows for the tooltip and legend", () => {
    const result = split([{ id: "a", points: points([[0, 1], [10, null], [20, 3]]) }]);
    expect(result.rows.map((r) => r.a)).toEqual([1, null, 3]);
  });

  it("drops a leading gap without producing an empty run", () => {
    const result = split([{ id: "a", points: points([[0, null], [10, 2], [20, 3]]) }]);
    expect(drawn(result)).toEqual({ "a::run0": [10, 20] });
    expect(result.plots.map((p) => p.isolatedSample)).toEqual([false]);
  });

  it("ends the line at a trailing gap", () => {
    const result = split([{ id: "a", points: points([[0, 1], [10, 2], [20, null]]) }]);
    expect(drawn(result)).toEqual({ "a::run0": [0, 10] });
  });

  it("draws nothing for a series that is all gaps", () => {
    const result = split([{ id: "a", points: points([[0, null], [10, null]]) }]);
    expect(result.plots).toEqual([]);
  });

  it("marks a single sample between two gaps so the chart can draw it as a dot", () => {
    const result = split([{ id: "a", points: points([[0, 1], [10, null], [20, 5], [30, null], [40, 7], [50, 8]]) }]);
    expect(drawn(result)).toEqual({ "a::run0": [0], "a::run1": [20], "a::run2": [40, 50] });
    expect(result.plots.map((p) => p.isolatedSample)).toEqual([true, true, false]);
  });

  it("splits only the series that has a gap; the others keep their key and a whole-series plot", () => {
    const result = split([
      { id: "a", points: points([[0, 1], [10, null], [20, 3]]) },
      { id: "b", points: points([[0, 4], [10, 5], [20, 6]]) },
    ]);
    expect(result.plots.map((p) => p.dataKey)).toEqual(["a::run0", "a::run1", "b"]);
    expect(drawn(result).b).toEqual([0, 10, 20]);
  });

  it("keeps every run attached to its series so the stacked variant gives them one axis and one stack group", () => {
    const result = split([
      { id: "a", points: points([[0, 1], [10, null], [20, 3]]) },
      { id: "b", points: points([[0, 4], [20, 6]]) },
    ]);
    expect(result.plots.map((p) => p.series.key)).toEqual(["a", "a", "b"]);
    expect(result.plots[0]!.series).toBe(result.plots[1]!.series);
  });

  it("does not run a mirrored series' transform on a gap, so the run keeps the mirrored numbers", () => {
    const series = resolveSeries({ baseUrl: "/m/", series: [{ id: "w", transform: (v) => -v }], title: "T" });
    const rows = mergeSeries(series, [points([[0, 2], [10, null], [20, 3]])]);
    const result = splitGapRuns(series, rows);
    expect(result.rows.map((r) => [r.w, r["w::run0"], r["w::run1"]])).toEqual([
      [-2, -2, undefined],
      [null, undefined, undefined],
      [-3, undefined, -3],
    ]);
  });
});
