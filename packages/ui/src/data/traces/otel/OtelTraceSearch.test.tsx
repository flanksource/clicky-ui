import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { searchExample } from "./fixtures";
import { OtelTraceSearch } from "./OtelTraceSearch";

const follows = (later: Element, earlier: Element) => Boolean(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);

it("warns, beside the results it did find, that the attribute filter stopped at its span limit", () => {
  render(
    <OtelTraceSearch value={{ source: "lab" }} result={{ ...searchExample, truncated: { spanLimit: 100_000, checkedTraces: 1_234, candidateTraces: 9_876 } }}
      sources={[{ id: "lab", name: "Lab", type: "opensearch" }]} onChange={vi.fn()} onOpen={vi.fn()} href={id => `/t/${id}`} onCancel={vi.fn()} onRetry={vi.fn()} />,
  );
  expect(screen.getByText(/Results truncated at 100,000 spans/)).toHaveTextContent(
    "Results truncated at 100,000 spans: the attribute filters checked the newest 1,234 of 9,876 traces. Narrow the time range or add filters to check the rest.",
  );
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByRole("table")).toBeInTheDocument();
});

it("puts the filter bar between the aggregation and the table it filters", () => {
  render(
    <OtelTraceSearch value={{ source: "lab" }} result={searchExample} sources={[{ id: "lab", name: "Lab", type: "opensearch" }]}
      onChange={vi.fn()} onOpen={vi.fn()} href={id => `/t/${id}`} onCancel={vi.fn()} onRetry={vi.fn()} />,
  );
  const summary = screen.getByText(/trace matches/);
  const scatter = screen.getByRole("figure", { name: "Duration over time" });
  const filters = screen.getByRole("combobox", { name: "Source" });
  const table = screen.getByRole("table");
  expect([follows(scatter, summary), follows(filters, scatter), follows(table, filters)]).toEqual([true, true, true]);
});
