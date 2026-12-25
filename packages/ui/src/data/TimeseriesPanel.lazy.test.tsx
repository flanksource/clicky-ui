import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { TimeseriesPanel } from "./TimeseriesPanel";

// The chart library arrives when a test says so, not when the runner happens to have it cached.
const library = vi.hoisted(() => {
  let arrive = () => {};
  const arrived = new Promise<void>((resolve) => { arrive = resolve; });
  return { arrived, arrive };
});
vi.mock("./TimeseriesPanel.chart", async (original) => {
  await library.arrived;
  return original();
});

const POINTS = [
  { at: "2026-06-02T00:00:00Z", value: 1 },
  { at: "2026-06-02T00:00:05Z", value: 2 },
];

function renderPanel() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <TimeseriesPanel
        title="CPU"
        baseUrl="/m/"
        refreshMs={0}
        height={90}
        series={[{ id: "cpu", label: "CPU" }]}
        fetcher={async (url) => ({ id: url, points: POINTS })}
      />
    </QueryClientProvider>,
  );
}

describe("TimeseriesPanel chart loading", () => {
  it("holds the chart's height with a loader, then draws the chart", async () => {
    const { container } = renderPanel();

    // The expand button appears with the data, before the chart library has arrived.
    await screen.findByRole("button", { name: "Expand chart" });
    const loader = screen.getByRole("status", { name: "Loading" });
    const slot = loader.parentElement!;
    expect(slot.style.height).toBe("90px");
    expect(loader).not.toHaveClass("min-h-32");
    expect(container.querySelector(".recharts-responsive-container")).toBeNull();

    library.arrive();

    await expect.poll(() => container.querySelector(".recharts-responsive-container"), { timeout: 10_000 }).not.toBeNull();
    expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
    expect(slot.style.height).toBe("90px");
  });

  it("draws the chart at once when the library has already arrived", async () => {
    const { container } = renderPanel();

    await screen.findByRole("button", { name: "Expand chart" });
    expect(container.querySelector(".recharts-responsive-container")).not.toBeNull();
    expect(screen.queryByRole("status", { name: "Loading" })).toBeNull();
  });
});
