import { describe, expect, it } from "vitest";
import { TrendChart } from "./TrendChart";
import { numAttr, renderStatic, rootSvg, texts } from "./chart.test-utils";

const X = ["2026-08-16", "2026-08-17", "2026-08-18"];
const SERIES = [
  { label: "runs", values: [3, 47, 120] },
  { label: "failures", values: [0, 5, 9] },
];

describe("TrendChart", () => {
  it("honours width and height on the svg and its viewBox", () => {
    const svg = rootSvg(renderStatic(<TrendChart height={180} legend={false} series={SERIES} width={360} x={X} />));
    expect([svg.getAttribute("width"), svg.getAttribute("height"), svg.getAttribute("viewBox")]).toEqual([
      "360",
      "180",
      "0 0 360 180",
    ]);
  });

  it("draws a y axis of nice ticks starting at 0", () => {
    const host = renderStatic(<TrendChart height={180} series={SERIES} width={360} x={X} />);
    expect(texts(host, '[data-role="y-tick"]')).toEqual(["0", "50", "100", "150"]);
  });

  it("formats y ticks with yFormat", () => {
    const host = renderStatic(<TrendChart height={180} series={SERIES} width={360} x={X} yFormat={(n) => `${n}ms`} />);
    expect(texts(host, '[data-role="y-tick"]')).toEqual(["0ms", "50ms", "100ms", "150ms"]);
  });

  it("spaces points evenly and maps them onto the y scale", () => {
    const host = renderStatic(<TrendChart height={180} series={SERIES} width={360} x={X} />);
    const points = (host.querySelector('[data-series="runs"] polyline')?.getAttribute("points") ?? "")
      .split(" ")
      .map((pair) => pair.split(",").map(Number) as [number, number]);
    expect(points).toHaveLength(3);
    const [[x0, y0], [x1, y1], [x2, y2]] = points as [[number, number], [number, number], [number, number]];
    expect(x1 - x0).toBeCloseTo(x2 - x1, 2);
    // y grows downward: (y0 - y1) / (y0 - y2) == (47 - 3) / (120 - 3)
    expect((y0 - y1) / (y0 - y2)).toBeCloseTo(44 / 117, 2);
  });

  it("formats ISO dates on the x axis by default and with xFormat when given", () => {
    const host = renderStatic(<TrendChart height={180} series={SERIES} width={360} x={X} />);
    expect(texts(host, '[data-role="x-label"]')).toEqual(["Aug 16", "Aug 17", "Aug 18"]);
    const custom = renderStatic(<TrendChart height={180} series={SERIES} width={360} x={X} xFormat={(x) => x.slice(8)} />);
    expect(texts(custom, '[data-role="x-label"]')).toEqual(["16", "17", "18"]);
  });

  it("thins crowded x labels", () => {
    const x = Array.from({ length: 60 }, (_, i) => `2026-0${1 + Math.floor(i / 28)}-${String((i % 28) + 1).padStart(2, "0")}`);
    const host = renderStatic(
      <TrendChart height={180} series={[{ label: "n", values: x.map((_, i) => i) }]} width={360} x={x} />,
    );
    const shown = Array.from(host.querySelectorAll('[data-role="x-label"]')).map((label) => numAttr(label, "x"));
    expect(shown.length).toBeGreaterThan(1);
    expect(shown.length).toBeLessThan(x.length);
    // "Jan 28" is 6 characters: at an 11px font at least 30px wide.
    shown.slice(1).forEach((pos, i) => expect(pos - shown[i]!).toBeGreaterThanOrEqual(30));
  });

  it("explains every x position in an SVG title", () => {
    const host = renderStatic(<TrendChart height={180} series={SERIES} width={360} x={X} />);
    expect(texts(host, '[data-role="hover"] > title')).toEqual([
      "Aug 16 — runs: 3 · failures: 0",
      "Aug 17 — runs: 47 · failures: 5",
      "Aug 18 — runs: 120 · failures: 9",
    ]);
  });

  it("fills the area only in the area variant", () => {
    const line = renderStatic(<TrendChart height={180} series={SERIES} width={360} x={X} />);
    expect(line.querySelectorAll('[data-mark="area"]')).toHaveLength(0);
    const area = renderStatic(<TrendChart height={180} series={SERIES} variant="area" width={360} x={X} />);
    expect(area.querySelectorAll('[data-mark="area"]')).toHaveLength(2);
  });

  it("strokes series with categorical tokens that carry hex fallbacks", () => {
    const host = renderStatic(<TrendChart height={180} series={SERIES} width={360} x={X} />);
    expect(Array.from(host.querySelectorAll("polyline")).map((line) => line.getAttribute("stroke"))).toEqual([
      "var(--chart-1, #0284c7)",
      "var(--chart-2, #d97706)",
    ]);
  });

  it("renders a legend for multiple series by default", () => {
    expect(texts(renderStatic(<TrendChart height={180} series={SERIES} width={360} x={X} />), "li")).toEqual([
      "runs",
      "failures",
    ]);
  });

  it("renders an explicit empty state", () => {
    const host = renderStatic(<TrendChart height={180} series={[]} width={360} x={[]} />);
    expect([numAttr(rootSvg(host), "width"), numAttr(rootSvg(host), "height")]).toEqual([360, 180]);
    expect(texts(host, "text")).toEqual(["No data"]);
  });

  describe("missing points", () => {
    const X4 = ["2026-08-16", "2026-08-17", "2026-08-18", "2026-08-19"];
    const pairs = (host: HTMLElement, selector: string) =>
      Array.from(host.querySelectorAll(selector)).map((line) =>
        (line.getAttribute("points") ?? "").split(" ").map((pair) => pair.split(",").map(Number) as [number, number]),
      );

    it("draws a null as a gap: no segment across it, and no point at its position", () => {
      const host = renderStatic(
        <TrendChart height={180} legend={false} series={[{ label: "rate", values: [3, null, 120, 40] }]} width={360} x={X4} />,
      );
      const lines = pairs(host, '[data-series="rate"] polyline');
      expect(lines).toHaveLength(1);
      expect(lines[0]).toHaveLength(2);
      const full = renderStatic(
        <TrendChart height={180} legend={false} series={[{ label: "rate", values: [3, 47, 120, 40] }]} width={360} x={X4} />,
      );
      // The two points after the gap keep the x they have in the complete series.
      expect(lines[0]!.map(([px]) => px)).toEqual(pairs(full, "polyline")[0]!.slice(2).map(([px]) => px));
      // An isolated point before the gap is a dot, the last point is the end dot, and nothing marks the gap.
      expect(Array.from(host.querySelectorAll("circle")).map((circle) => circle.getAttribute("r"))).toEqual(["3", "4"]);
    });

    it("splits the area at a gap", () => {
      const host = renderStatic(
        <TrendChart height={180} legend={false} series={[{ label: "rate", values: [1, 2, null, 3, 4] }]} variant="area" width={360} x={[...X4, "2026-08-20"]} />,
      );
      expect(host.querySelectorAll('[data-mark="area"]')).toHaveLength(2);
      expect(host.querySelectorAll("polyline")).toHaveLength(2);
    });

    it("keeps a leading gap from pulling the first point to the axis", () => {
      const lead = renderStatic(<TrendChart height={180} legend={false} series={[{ label: "rate", values: [null, 5, 7, 9] }]} width={360} x={X4} />);
      const full = renderStatic(<TrendChart height={180} legend={false} series={[{ label: "rate", values: [1, 5, 7, 9] }]} width={360} x={X4} />);
      expect(pairs(lead, "polyline")[0]!.map(([px]) => px)).toEqual(pairs(full, "polyline")[0]!.slice(1).map(([px]) => px));
    });

    it("says no data in the hover title instead of showing 0", () => {
      const host = renderStatic(
        <TrendChart
          height={180}
          series={[
            { label: "runs", values: [3, null, 120, 40] },
            { label: "rate", values: [null, 0.5, null, 0.25] },
          ]}
          width={360}
          x={X4}
        />,
      );
      expect(texts(host, '[data-role="hover"] > title')).toEqual([
        "Aug 16 — runs: 3 · rate: no data",
        "Aug 17 — runs: no data · rate: 0.5",
        "Aug 18 — runs: 120 · rate: no data",
        "Aug 19 — runs: 40 · rate: 0.25",
      ]);
    });

    it("lists series in the legend by label only", () => {
      const host = renderStatic(
        <TrendChart height={180} series={[{ label: "runs", values: [null, 1, 2, 3] }, { label: "rate", values: [4, null, null, 1] }]} width={360} x={X4} />,
      );
      expect(texts(host, "li")).toEqual(["runs", "rate"]);
    });

    it("scales the y axis to the present values only", () => {
      const host = renderStatic(<TrendChart height={180} series={[{ label: "n", values: [null, 10, 20, null] }]} width={360} x={X4} />);
      expect(texts(host, '[data-role="y-tick"]')).toEqual(["0", "5", "10", "15", "20"]);
    });

    it("draws nothing for a series with no present value, without failing", () => {
      const host = renderStatic(<TrendChart height={180} series={[{ label: "n", values: [null, null, null, null] }]} width={360} x={X4} />);
      expect(host.querySelectorAll("polyline, circle, [data-mark='area']")).toHaveLength(0);
    });

    it("still rejects NaN and infinite values", () => {
      [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY].forEach((bad) =>
        expect(() =>
          renderStatic(<TrendChart height={180} series={[{ label: "n", values: [1, bad, 2, 3] }]} width={360} x={X4} />),
        ).toThrow(/n\[1\].*finite/),
      );
    });

    it("counts a null toward the series length", () => {
      expect(() =>
        renderStatic(<TrendChart height={180} series={[{ label: "short", values: [1, null] }]} width={360} x={X} />),
      ).toThrow(/short.*2 values.*3 x/);
    });
  });

  it("fails loudly when a series does not align with x", () => {
    expect(() =>
      renderStatic(<TrendChart height={180} series={[{ label: "short", values: [1, 2] }]} width={360} x={X} />),
    ).toThrow(/short.*2 values.*3 x/);
  });
});
