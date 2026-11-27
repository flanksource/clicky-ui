import { render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { TimeseriesPanel, type TimeseriesPoint } from "./TimeseriesPanel";
import { latestValue } from "./timeseries-query";

const AT = ["2026-06-02T00:00:00Z", "2026-06-02T00:00:05Z", "2026-06-02T00:00:10Z"];

function renderPanel(cpu: (number | null)[], series: { id: string; label: string; unit: string }[]) {
  const points = (values: (number | null)[]): TimeseriesPoint[] => values.map((value, i) => ({ at: AT[i]!, value }));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <TimeseriesPanel
        title="Host"
        baseUrl="/m/"
        refreshMs={0}
        expandable={false}
        series={series}
        fetcher={async (url) => ({ id: url, points: points(url.includes("/m/cpu") ? cpu : [1, 2, 3]) })}
      />
    </QueryClientProvider>,
  );
}

const CPU = { id: "cpu", label: "CPU", unit: "percent" };
const LOAD = { id: "load", label: "load", unit: "short" };

describe("latestValue (gauge and core-bar readings)", () => {
  const at = AT[0]!;

  it("is the last point's number", () => {
    expect(latestValue({ points: [{ at, value: 1 }, { at, value: 4 }] })).toBe(4);
  });

  it("is undefined when the last point is a gap, not the previous number", () => {
    expect(latestValue({ points: [{ at, value: 4 }, { at, value: null }] })).toBeUndefined();
  });
});

describe("TimeseriesPanel with a missing latest sample", () => {
  it("legend reads 'no data' for the gapped series instead of its last known value", async () => {
    renderPanel([25, 30, null], [CPU, LOAD]);
    const cpu = (await screen.findByText("CPU")).closest("li")!;
    expect(within(cpu).getByText("no data")).toBeInTheDocument();
    expect(within(cpu).queryByText(/30/)).toBeNull();
  });

  it("legend keeps the latest number when only an older sample is a gap", async () => {
    renderPanel([25, null, 30], [CPU, LOAD]);
    const cpu = (await screen.findByText("CPU")).closest("li")!;
    expect(within(cpu).getByText("30%")).toBeInTheDocument();
    expect(within(cpu).queryByText("no data")).toBeNull();
  });

  it("the breakdown view shows 'no data' for a gapped series, not 0 or 0%", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    render(
      <QueryClientProvider client={queryClient}>
        <TimeseriesPanel
          title="Heap"
          baseUrl="/m/"
          refreshMs={0}
          variant="breakdown"
          total={100}
          series={[{ id: "cpu", label: "CPU", unit: "percent" }, { id: "load", label: "load", unit: "short" }]}
          fetcher={async (url) => ({
            id: url,
            points: [
              { at: AT[0]!, value: 50 },
              { at: AT[1]!, value: url.includes("/m/cpu") ? null : 40 },
            ],
          })}
        />
      </QueryClientProvider>,
    );
    // The breakdown renders at once from zeros; the polled samples arrive after.
    const row = (label: string) => screen.getByText(label).closest("li")!;
    await waitFor(() => expect(within(row("CPU")).getByText("no data")).toBeInTheDocument());
    expect(within(row("CPU")).queryByText(/%/)).toBeNull();
    expect(within(row("load")).getByText("40%")).toBeInTheDocument();
  });

  it("single-series header readout reads 'no data' when the latest sample is a gap", async () => {
    renderPanel([25, 30, null], [CPU]);
    expect(await screen.findByText("no data")).toBeInTheDocument();
    expect(screen.queryByText("30%")).toBeNull();
  });
});
