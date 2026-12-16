import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MultiGaugeBar } from "./MultiGaugeBar";

describe("MultiGaugeBar", () => {
  it("can omit the scale ticks while retaining the maximum and observation legend", () => {
    const { container, getByText } = render(
      <MultiGaugeBar
        label="CPU"
        max={16}
        showTicks={false}
        markers={[{ label: "P95", value: 15 }]}
      />,
    );
    expect(container.querySelector("[data-gauge-tick]")).toBeNull();
    expect(container.querySelector("[data-gauge-max]")).toHaveTextContent("16");
    expect(getByText("P95")).toBeInTheDocument();
  });

  it("labels a snapshot and retains a capacity marker without a duplicate legend entry", () => {
    const { container, getByRole, getByText, queryByText } = render(
      <MultiGaugeBar
        label="Disk"
        average={64}
        valueLabel="Used"
        max={100}
        markers={[
          { label: "Data", value: 60 },
          { label: "Limit", value: 100, hideFromLegend: true },
        ]}
      />,
    );
    expect(queryByText("Limit")).toBeNull();
    expect(getByText("Used").parentElement).toHaveTextContent("Used 64");
    expect(getByText("Used").parentElement).toHaveAttribute("title", "Used 64");
    expect(getByText("Data").parentElement).toHaveAttribute("title", "Data 60");
    expect(getByText("Data")).toBeInTheDocument();
    expect(container.querySelector('[data-gauge-marker="Limit"]')).toHaveAttribute("title", "Limit: 100");
    expect(getByRole("img")).toHaveAccessibleName(/Used 64.*Limit 100/);
  });
  it.each([
    [0, "outside", "0%"],
    [2, "outside", "2%"],
    [97, "inside", "0%"],
  ])("places the static label on the wider side at %i%%", (average, side, left) => {
    const container = document.createElement("div");
    container.innerHTML = renderToStaticMarkup(
      <MultiGaugeBar label="CPU" average={average} max={100} />,
    );
    const usage = container.querySelector("[data-gauge-usage]");
    expect(usage).toHaveAttribute("data-gauge-usage", side);
    expect(usage).toHaveStyle({ left });
  });
  it("shows usage inside the bar, the maximum at its end, and markers on one scale", () => {
    const { container, getByText } = render(
      <MultiGaugeBar
        label="Heap"
        average={40}
        max={100}
        markers={[
          { label: "P95", value: 80 },
          { label: "Max", value: 90 },
        ]}
      />,
    );
    expect(container.querySelector("[data-gauge-fill]")).toHaveStyle({
      width: "40%",
    });
    expect(container.querySelector('[data-gauge-marker="P95"]')).toHaveStyle({
      left: "80%",
    });
    expect(getByText("Avg").parentElement).toHaveTextContent("Avg 40");
    expect(getByText("Avg").closest("[data-gauge-track]")).toBeNull();
    expect(getByText("Heap")).toBeInTheDocument();
    expect(container.querySelector("[data-gauge-usage]")).toHaveTextContent(
      "40",
    );
    expect(
      container
        .querySelector("[data-gauge-usage]")
        ?.closest("[data-gauge-track]"),
    ).not.toBeNull();
    expect(container.querySelector("[data-gauge-max]")).toHaveTextContent(
      "100",
    );
    expect(
      container
        .querySelector("[data-gauge-max]")
        ?.closest("[data-gauge-track]"),
    ).toBeNull();
    expect(container.querySelectorAll("[data-gauge-tick]")).toHaveLength(4);
    expect(
      container.querySelector("[data-gauge-marker] svg"),
    ).toBeInTheDocument();
    expect(
      container.querySelector('[data-gauge-marker="P95"]'),
    ).toHaveAttribute("data-gauge-shape", "pointer");
    expect(container.querySelector('[data-gauge-marker="P95"]')).toHaveStyle({
      height: "8px",
    });
  });
  it("distinguishes a request range, percentile pointers and a limit on one scale", () => {
    const { container, getByRole } = render(
      <MultiGaugeBar
        label="CPU"
        average={1.24}
        max={4}
        markers={[
          { label: "Request", value: 2, shape: "range" },
          { label: "P90", value: 2, tone: "warning" },
          { label: "P95", value: 2.4, tone: "danger" },
          { label: "Limit", value: 4, shape: "pointer" },
        ]}
      />,
    );
    expect(container.querySelector("[data-gauge-fill]")).toHaveStyle({
      width: "31%",
    });
    expect(
      container.querySelector('[data-gauge-marker="Request"]'),
    ).toHaveStyle({ width: "50%", left: "0%" });
    expect(container.querySelector('[data-gauge-marker="P90"]')).toHaveStyle({
      left: "50%",
    });
    expect(
      container.querySelector('[data-gauge-marker="Limit"]'),
    ).toHaveAttribute("data-gauge-shape", "pointer");
    expect(getByRole("img")).toHaveAccessibleName(
      /CPU.*Average 1.24.*Request 2.*P90 2.*P95 2.4.*Limit 4/,
    );
  });
  it("expands the scale when observations exceed the configured ceiling", () => {
    const { container } = render(
      <MultiGaugeBar
        label="Memory"
        average={6}
        max={4}
        markers={[{ label: "Limit", value: 4, shape: "pointer" }]}
      />,
    );
    expect(container.querySelector("[data-gauge-fill]")).toHaveStyle({
      width: "100%",
    });
    expect(container.querySelector('[data-gauge-marker="Limit"]')).toHaveStyle({
      left: `${(4 / 6) * 100}%`,
    });
    expect(container.querySelector("[data-gauge-max]")).toHaveTextContent("6");
  });
  it("retains zero values without dividing by zero or substituting an average", () => {
    const { container, getByText } = render(
      <MultiGaugeBar
        label="Queue"
        max={0}
        markers={[{ label: "Max", value: 0 }]}
      />,
    );
    expect(getByText("Avg not collected")).toBeInTheDocument();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
  });
  it("keeps coincident pointers at the same value in distinct lanes", () => {
    const { container } = render(
      <MultiGaugeBar
        label="CPU"
        average={50}
        markers={[
          { label: "P90", value: 80 },
          { label: "P95", value: 80 },
        ]}
      />,
    );
    const markers = container.querySelectorAll<HTMLElement>(
      "[data-gauge-marker]",
    );
    expect(markers[0]?.style.left).toBe(markers[1]?.style.left);
    expect(markers[0]?.style.top).not.toBe(markers[1]?.style.top);
  });
  it("renders a compact table cell with usage, units and maximum while retaining accessible marker values", () => {
    const { container, getByRole, queryByText } = render(
      <MultiGaugeBar
        label="CPU"
        unit="cores"
        average={0.12}
        max={2}
        variant="cell"
        markers={[{ label: "P95", value: 0.9 }]}
      />,
    );
    expect(container.querySelector("[data-gauge-usage]")).toHaveTextContent(
      "0.12",
    );
    expect(container.querySelector("[data-gauge-max]")).toHaveTextContent(
      "2 cores",
    );
    expect(container.querySelectorAll("[data-gauge-tick]")).toHaveLength(0);
    expect(queryByText("CPU")).toBeNull();
    expect(getByRole("img")).toHaveAccessibleName(
      /CPU.*cores.*Average 0.12.*P95 0.9/,
    );
  });
  it("renders a thin small track without inline usage text while keeping the fill, markers and accessible values", () => {
    const { container, getByRole } = render(
      <MultiGaugeBar
        label="Heap"
        average={3}
        max={6}
        variant="cell"
        size="sm"
        markers={[{ label: "P95", value: 4.5, tone: "danger" }]}
      />,
    );
    expect(container.querySelector("[data-gauge-track]")).toHaveClass("h-2");
    expect(container.querySelector("[data-gauge-usage]")).toBeNull();
    expect(
      (container.querySelector("[data-gauge-fill]") as HTMLElement).style.width,
    ).toBe("50%");
    expect(
      (container.querySelector('[data-gauge-marker="P95"]') as HTMLElement)
        .style.left,
    ).toBe("75%");
    expect(getByRole("img")).toHaveAccessibleName(/Heap.*Average 3.*P95 4.5/);
  });
  it("places pointers below the track, pointing up, when markerSide is bottom", () => {
    const trackHeightPx = 24;
    const laneHeightPx = 8;
    const { container } = render(
      <MultiGaugeBar
        label="CPU"
        average={50}
        markerSide="bottom"
        markers={[
          { label: "P90", value: 80 },
          { label: "P95", value: 80 },
        ]}
      />,
    );
    const marker = (label: string) =>
      container.querySelector<HTMLElement>(`[data-gauge-marker="${label}"]`);
    expect(marker("P90")?.style.top).toBe(`${trackHeightPx}px`);
    expect(marker("P95")?.style.top).toBe(
      `${trackHeightPx + laneHeightPx}px`,
    );
    expect(marker("P90")?.querySelector("path")).toHaveAttribute(
      "d",
      "M0 8H10L5 0Z",
    );
    expect(
      container.querySelector<HTMLElement>("[data-gauge-max]")?.style
        .paddingTop,
    ).toBe("0px");
  });
  describe("tick marker shape", () => {
    const trackHeightPx = 24;
    const tickOverhangPx = 2;
    const renderTicks = (props: Partial<Parameters<typeof MultiGaugeBar>[0]> = {}) =>
      render(
        <MultiGaugeBar
          label="Lag"
          average={30}
          max={100}
          variant="cell"
          markers={[
            { label: "Warn", value: 33, shape: "tick", tone: "warning" },
            { label: "Breach", value: 66, shape: "tick", tone: "danger" },
          ]}
          {...props}
        />,
      ).container;
    const tick = (container: HTMLElement, label: string) =>
      container.querySelector<HTMLElement>(`[data-gauge-marker="${label}"]`);

    it("draws a thin line crossing the track with no pointer triangle and no reserved marker band", () => {
      const container = renderTicks();

      expect(tick(container, "Warn")).toHaveAttribute("data-gauge-shape", "tick");
      expect(tick(container, "Warn")?.querySelector("svg")).toBeNull();
      expect(tick(container, "Warn")?.style.left).toBe("33%");
      expect(tick(container, "Warn")?.style.top).toBe(`-${tickOverhangPx}px`);
      expect(tick(container, "Warn")?.style.height).toBe(`${trackHeightPx + tickOverhangPx * 2}px`);
      expect(container.querySelector<HTMLElement>("[data-gauge-track]")?.parentElement?.style.paddingTop).toBe("0px");
    });

    it("keeps ticks at the same value on one line instead of stacking them in lanes", () => {
      const container = renderTicks({
        markers: [
          { label: "Warn", value: 50, shape: "tick" },
          { label: "Breach", value: 50, shape: "tick" },
        ],
      });

      expect(tick(container, "Warn")?.style.top).toBe(tick(container, "Breach")?.style.top);
    });

    it("keeps the pointer band when pointers are mixed with ticks", () => {
      const container = renderTicks({
        markers: [
          { label: "Warn", value: 33, shape: "tick" },
          { label: "Limit", value: 100, shape: "pointer" },
        ],
      });

      expect(container.querySelector<HTMLElement>("[data-gauge-track]")?.parentElement?.style.paddingTop).toBe("8px");
    });
  });
  describe("usage label placement", () => {
    const labelWidthPx = 40;
    let fillWidthPx = 0;
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
        function (this: HTMLElement) {
          if (this.hasAttribute("data-gauge-fill")) return fillWidthPx;
          if (this.hasAttribute("data-gauge-usage")) return labelWidthPx;
          return 0;
        },
      );
    });
    afterEach(() => vi.restoreAllMocks());

    const renderUsage = () =>
      render(<MultiGaugeBar label="Lag" average={25} max={100} variant="cell" />)
        .container.querySelector<HTMLElement>("[data-gauge-usage]");

    it("keeps the value inside the fill when it fits", () => {
      fillWidthPx = labelWidthPx + 1;
      const usage = renderUsage();
      expect(usage).toHaveAttribute("data-gauge-usage", "inside");
      expect(usage).toHaveClass("text-white");
      expect(usage?.style.left).toBe("0%");
    });

    it("moves the value after the fill when it does not fit inside", () => {
      fillWidthPx = labelWidthPx - 1;
      const usage = renderUsage();
      expect(usage).toHaveAttribute("data-gauge-usage", "outside");
      expect(usage).not.toHaveClass("text-white");
      expect(usage?.style.left).toBe("25%");
      expect(usage).toHaveTextContent("25");
    });
  });
  it("rejects invalid observations", () => {
    expect(() =>
      render(<MultiGaugeBar label="Invalid" average={-1} />),
    ).toThrow("non-negative");
  });
});
