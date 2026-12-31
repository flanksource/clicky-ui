import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { compileProcessRows, goProfileRecords, processDetailRows, processFacetSampleRows, processSampleRows } from "./fixtures";
import { ProcessTracePanel, type ProcessTracePanelProps } from "./ProcessTracePanel";

const busy = processDetailRows.find((row) => row.key === "101:100")!;

const panel = (props: Partial<ProcessTracePanelProps> = {}) => (
  <ProcessTracePanel nodes={processDetailRows} samples={processSampleRows} {...props} />
);

const row = (key: string) => document.querySelector<HTMLElement>(`[data-process-key="${key}"]`)!;
const detail = () => document.querySelector<HTMLElement>("[data-process-detail]");

describe("ProcessTracePanel", () => {
  it("shows the tree beside the detail of the process clicked", () => {
    render(panel());
    expect(screen.getByText("Select a process to view its trace")).toBeInTheDocument();
    fireEvent.click(row(busy.key));
    expect(detail()).toHaveAttribute("data-process-detail", busy.key);
  });

  it("leaves the selection to a host that controls it", () => {
    const onSelect = vi.fn();
    const { rerender } = render(panel({ selectedKey: null, onSelect }));
    fireEvent.click(row(busy.key));
    expect(onSelect).toHaveBeenCalledWith(busy.key);
    expect(detail()).toBeNull();
    rerender(panel({ selectedKey: busy.key, onSelect }));
    expect(detail()).toHaveAttribute("data-process-detail", busy.key);
  });

  it("counts the processes and hides exited ones, by itself or for its host", () => {
    render(panel());
    fireEvent.click(screen.getByRole("checkbox", { name: "Hide exited" }));
    expect(screen.getByRole("checkbox", { name: "Hide exited" })).toBeChecked();
    expect(row("102:101")).toBeNull();
  });

  it("offers to include the children in the readings of a process that has some", () => {
    const { rerender } = render(panel({ selectedKey: busy.key }));
    expect(screen.getByRole("switch", { name: "Include children" })).not.toBeChecked();
    rerender(panel({ selectedKey: "102:101" }));
    expect(screen.queryByRole("switch", { name: "Include children" })).not.toBeInTheDocument();
  });

  it("is read-only unless the host can collect and refresh", () => {
    render(panel({ selectedKey: busy.key, samples: processFacetSampleRows }));
    expect(screen.queryByRole("button", { name: "Refresh facets" })).not.toBeInTheDocument();
    expect(document.querySelector("[data-stack-actions]")).toBeNull();
    expect(screen.queryByText("Go profiles")).not.toBeInTheDocument();
  });

  it("offers a stack collection and a facet refresh when the host can do them", () => {
    const onCollectStack = vi.fn();
    const onRefreshFacets = vi.fn();
    render(panel({ selectedKey: busy.key, samples: processFacetSampleRows, onCollectStack, onRefreshFacets }));
    fireEvent.click(screen.getByRole("button", { name: "Refresh facets" }));
    expect(onRefreshFacets).toHaveBeenCalledWith(busy.key);
    fireEvent.click(within(document.querySelector<HTMLElement>("[data-stack-actions]")!).getAllByRole("button")[0]!);
    expect(onCollectStack).toHaveBeenCalledWith(busy.key, busy.stackTransports![0]!.transport);
  });

  it("offers no facet refresh when the capture armed no facet", () => {
    render(panel({ selectedKey: busy.key, onRefreshFacets: vi.fn() }));
    expect(screen.queryByRole("button", { name: "Refresh facets" })).not.toBeInTheDocument();
  });

  it("shows a failed refresh or collection only for the process it was asked of", () => {
    const handlers = { samples: processFacetSampleRows, onRefreshFacets: vi.fn(), onCollectStack: vi.fn() };
    const { rerender } = render(panel({ ...handlers, selectedKey: busy.key }));
    fireEvent.click(screen.getByRole("button", { name: "Refresh facets" }));
    fireEvent.click(within(document.querySelector<HTMLElement>("[data-stack-actions]")!).getAllByRole("button")[0]!);
    const failed = { ...handlers, refreshError: "read facets: permission denied", collectError: "collect stack: no such process" };
    rerender(panel({ ...failed, selectedKey: busy.key }));
    expect(screen.getByText(/permission denied/)).toBeInTheDocument();
    expect(screen.getByText(/no such process/)).toBeInTheDocument();
    rerender(panel({ ...failed, selectedKey: "100:1" }));
    expect(screen.queryByText(/permission denied/)).not.toBeInTheDocument();
    expect(screen.queryByText(/no such process/)).not.toBeInTheDocument();
  });

  it("adds the host's links to the overview and its sections below the detail", () => {
    render(panel({
      selectedKey: busy.key,
      renderLinks: (node) => <a href="#step">Step of pid {node.pid}</a>,
      renderSections: (node) => <div>Cache use of pid {node.pid}</div>,
    }));
    expect(screen.getByRole("link", { name: "Step of pid 101" })).toBeInTheDocument();
    expect(screen.getByText("Cache use of pid 101")).toBeInTheDocument();
  });

  it("shows the Go profiles of a process that has some, with their download", () => {
    const profiled = goProfileRecords[0]!.key;
    render(panel({ selectedKey: profiled, goprof: goProfileRecords, goprofExportUrl: "/export?format=pprof" }));
    expect(screen.getByText("Go profiles")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Download pprof" })).toHaveAttribute("href", "/export?format=pprof");
  });

  it("waits for a trace that has not arrived", () => {
    render(panel({ nodes: [], samples: [], loading: true }));
    expect(screen.getByRole("status")).toHaveTextContent("Waiting for process trace");
  });

  it("says that a trace holds no processes", () => {
    render(panel({ nodes: [], samples: [] }));
    expect(screen.getByText("No processes recorded")).toBeInTheDocument();
  });

  it("shows a failure above the last good data", () => {
    render(panel({ error: "export process window failed (500)" }));
    expect(screen.getByRole("alert")).toHaveTextContent("export process window failed (500)");
    expect(row(busy.key)).not.toBeNull();
  });

  it("shows only the failure, in place of the tree and detail, when no process could be read", () => {
    const retry = vi.fn();
    const failed = { nodes: [], samples: [], error: "read process stream (403): permission denied" };
    const { rerender } = render(panel(failed));
    expect(screen.getByRole("alert")).toHaveTextContent("permission denied");
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(screen.queryByRole("tree")).not.toBeInTheDocument();
    expect(screen.queryByText("0 processes")).not.toBeInTheDocument();
    expect(screen.queryByText("Select a process to view its trace")).not.toBeInTheDocument();
    rerender(panel({ ...failed, loading: true, retry }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("offers a retry with a failure only when the host can retry", () => {
    const retry = vi.fn();
    const { rerender } = render(panel({ error: "export failed (500)" }));
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    rerender(panel({ error: "export failed (500)", retry }));
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
    rerender(panel({ retry }));
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("says quietly that history is still loading", () => {
    const { rerender } = render(panel({ loadingHistory: true }));
    expect(screen.getByText("loading history…")).toBeInTheDocument();
    rerender(panel({ loadingHistory: false }));
    expect(screen.queryByText("loading history…")).not.toBeInTheDocument();
  });

  it("says why there are no process details, in place of the tree and detail", () => {
    render(panel({ nodes: [], samples: [], unavailable: "Recorded before process details were kept" }));
    expect(screen.getByText("No process details")).toBeInTheDocument();
    expect(screen.getByText("Recorded before process details were kept")).toBeInTheDocument();
    expect(screen.queryByRole("tree")).not.toBeInTheDocument();
  });

  it("tells 500 compilers of one name apart by their command", () => {
    render(panel({ nodes: compileProcessRows(500), samples: [] }));
    const commands = [...document.querySelectorAll("[data-process-command]")].map((el) => el.textContent ?? "");
    const compilers = commands.filter((command) => command.startsWith("… $WORK/"));
    expect(compilers).toHaveLength(500);
    expect(new Set(compilers.map((command) => command.slice(0, 20))).size).toBe(500);
  });
});
