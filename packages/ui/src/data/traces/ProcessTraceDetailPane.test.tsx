import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { processDetailRows, processFacetSampleRows } from "./fixtures";
import { ProcessTraceDetailPane } from "./ProcessTraceDetailPane";

const busy = processDetailRows.find((row) => row.key === "101:100")!;

describe("ProcessTraceDetailPane", () => {
  it("shows the detail of a process with the host's actions, without a tree", () => {
    const onRefreshFacets = vi.fn();
    render(<ProcessTraceDetailPane node={busy} samples={processFacetSampleRows} onRefreshFacets={onRefreshFacets} renderSections={() => <div>Host section</div>} />);
    expect(screen.queryByRole("tree")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "go" })).toBeInTheDocument();
    expect(screen.getByText("Host section")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Refresh facets" }));
    expect(onRefreshFacets).toHaveBeenCalledWith(busy.key);
  });

  it("shows why a host's refresh or collection was rejected, for that process only", async () => {
    const onRefreshFacets = vi.fn(() => Promise.reject(new Error("session is gone")));
    const onCollectStack = vi.fn(() => {
      throw new Error("no dumper for this process");
    });
    const handlers = { samples: processFacetSampleRows, onRefreshFacets, onCollectStack };
    const { rerender } = render(<ProcessTraceDetailPane node={busy} {...handlers} />);
    fireEvent.click(screen.getByRole("button", { name: "Refresh facets" }));
    fireEvent.click(document.querySelector<HTMLElement>("[data-stack-actions] button")!);
    expect(await screen.findByText(/session is gone/)).toBeInTheDocument();
    expect(screen.getByText(/no dumper for this process/)).toBeInTheDocument();
    rerender(<ProcessTraceDetailPane node={processDetailRows[0]!} {...handlers} />);
    expect(screen.queryByText(/session is gone/)).not.toBeInTheDocument();
    expect(screen.queryByText(/no dumper/)).not.toBeInTheDocument();
  });

  it("asks for a selection when there is no process", () => {
    render(<ProcessTraceDetailPane node={null} samples={[]} onRefreshFacets={vi.fn()} />);
    expect(screen.getByText("Select a process to view its trace")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh facets" })).not.toBeInTheDocument();
  });
});
