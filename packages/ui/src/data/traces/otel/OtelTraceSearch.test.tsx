import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { searchExample } from "./fixtures";
import { OtelTraceSearch } from "./OtelTraceSearch";

type Props = Parameters<typeof OtelTraceSearch>[0];
const search = (props: Partial<Props>) => (
  <OtelTraceSearch value={{ source: "lab" }} sources={[{ id: "lab", name: "Lab", type: "opensearch" }]}
    onChange={vi.fn()} onOpen={vi.fn()} href={id => `/t/${id}`} onCancel={vi.fn()} onRetry={vi.fn()} {...props} />
);

const follows = (later: Element, earlier: Element) => Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);

it("keeps the loaded rows and exposes a retry after a continuation failure", () => {
  const onLoadMore = vi.fn();
  render(search({ result: { ...searchExample, nextToken: "more" }, continuation: { onLoadMore, loading: false, error: "Timeout" } }));
  expect(screen.getByRole("table")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry loading more" }));
  expect(onLoadMore).toHaveBeenCalledOnce();
});

it("puts one filter bar above the chart, and the table below it", () => {
  const { container } = render(search({ result: searchExample }));
  const filters = screen.getByRole("combobox", { name: "Source" });
  const scatter = screen.getByRole("figure", { name: "Duration over time" });
  expect([follows(scatter, filters), follows(screen.getByRole("table"), scatter)]).toEqual([true, true]);
  expect(container.querySelectorAll("[data-slot=filter-bar]")).toHaveLength(1);
});

it.each<[string, Partial<Props>]>([
  ["the first search", { loading: true }],
  ["an empty result", { result: { traces: [], total: 0 } }],
  ["an error", { error: "refused" }],
])("keeps the filters through %s", (_, props) => {
  render(search(props));
  expect(screen.getByRole("combobox", { name: "Source" })).toBeEnabled();
});

const paged = { ...searchExample, total: 500, asOf: "2026-11-02T10:00:00Z" };

it("asks for another page of the same search, and for a new one on refresh", () => {
  const onChange = vi.fn();
  const onRetry = vi.fn();
  const { rerender } = render(search({ result: paged, onChange, onRetry }));
  expect(screen.queryByRole("button", { name: "Next page" })).toBeNull();
  expect(screen.queryByText("Rows per page")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(onRetry).toHaveBeenCalledOnce();
  rerender(search({ value: { source: "lab", asOf: paged.asOf }, result: paged, onChange, onRetry }));
  fireEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(onChange.mock.lastCall).toStrictEqual([{ asOf: undefined }]);
  expect(onRetry).toHaveBeenCalledOnce();
});

it("keeps the last results of the same source on screen while the next search loads or is cancelled", () => {
  const { rerender } = render(search({ result: paged }));
  const rows = screen.getAllByRole("row").length;
  rerender(search({ value: { source: "lab", lookback: "2h" }, loading: true }));
  expect(screen.getAllByRole("row")).toHaveLength(rows);
  expect(screen.getByRole("figure", { name: "Duration over time" })).toBeInTheDocument();
  expect(screen.getByRole("table").querySelector("thead")).toContainElement(screen.getByTestId("data-table-loading-bar"));
  rerender(search({ value: { source: "lab", lookback: "2h" } }));
  expect(screen.getAllByRole("row")).toHaveLength(rows);
  rerender(search({ value: { source: "other" }, loading: true }));
  expect(screen.queryByRole("figure", { name: "Duration over time" })).not.toBeInTheDocument();
});

it("keeps the last results of the same source when a search fails, marked above the plot", () => {
  const { rerender } = render(search({ result: paged }));
  rerender(search({ value: { source: "lab", lookback: "2h" }, error: "refused" }));
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent(/Showing results from the previous search, made at .*refused/);
  expect(follows(screen.getByRole("figure", { name: "Duration over time" }), alert)).toBe(true);
  rerender(search({ value: { source: "other" }, error: "refused" }));
  expect(screen.queryByRole("figure", { name: "Duration over time" })).not.toBeInTheDocument();
});

it.each([1, 100])("claims no exact total when more traces may match, and hides page controls for a batch of %i", (limit) => {
  render(
    <OtelTraceSearch value={{ source: "lab", limit }} result={{ ...searchExample, totalIsMinimum: true }} sources={[{ id: "lab", name: "Lab", type: "opensearch" }]}
      onChange={vi.fn()} onOpen={vi.fn()} href={id => `/t/${id}`} onCancel={vi.fn()} onRetry={vi.fn()} />,
  );
  expect(screen.getByText(/traces match/)).toHaveTextContent("1+ traces match");
  expect(screen.queryByText(/1-1 of/)).toBeNull();
  const button = screen.queryByRole<HTMLButtonElement>("button", { name: /next/i });
  expect(Boolean(button && !button.disabled)).toBe(false);
});

describe("the export in the table's menu", () => {
  const openMenu = () => fireEvent.click(screen.getByRole("button", { name: "Open column menu" }));

  it("asks the server for every page of the search on screen, and says why when it refuses", async () => {
    const fetched = vi.fn(() => Promise.resolve(new Response("only 3 of 9 traces could be read", { status: 422 })));
    vi.stubGlobal("fetch", fetched);
    try {
      const exportUrl = vi.fn(() => "/export");
      render(search({ value: { source: "lab" }, result: paged, exportUrl }));
      openMenu();
      expect(screen.queryByText("Download")).not.toBeInTheDocument();
      fireEvent.click(await screen.findByRole("menuitem", { name: "Export…" }));
      const dialog = within(screen.getByRole("dialog", { name: "Export traces" }));
      fireEvent.click(dialog.getByRole("radio", { name: "All matching traces" }));
      fireEvent.click(dialog.getByRole("radio", { name: "Excel" }));
      fireEvent.click(dialog.getByRole("button", { name: "Download" }));
      await waitFor(() => expect(exportUrl).toHaveBeenLastCalledWith("excel", { source: "lab", asOf: paged.asOf }));
      expect(fetched).toHaveBeenCalledWith("/export?scope=all");
      expect(await dialog.findByRole("alert")).toHaveTextContent("only 3 of 9 traces");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("is not offered where there is nowhere to export from", () => {
    render(search({ result: paged }));
    openMenu();
    expect(screen.queryByRole("menuitem", { name: "Export…" })).not.toBeInTheDocument();
  });
});
