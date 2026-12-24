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
  expect(screen.getByText(/up to 100,000 spans/)).toHaveTextContent(
    "The newest 1,234 of 9,876 traces were read, up to 100,000 spans. Narrow the time range, add filters or show fewer rows per page to see the rest.",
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

it.each([[1, true], [100, false]])("claims no exact total when more traces may match, and offers a next page after a full one of %i: %s", (limit, next) => {
  render(
    <OtelTraceSearch value={{ source: "lab", limit }} result={{ ...searchExample, totalIsMinimum: true }} sources={[{ id: "lab", name: "Lab", type: "opensearch" }]}
      onChange={vi.fn()} onOpen={vi.fn()} href={id => `/t/${id}`} onCancel={vi.fn()} onRetry={vi.fn()} />,
  );
  expect(screen.getByText(/traces match/)).toHaveTextContent("1+ traces match");
  expect(screen.getByText(/1-1 of ~1\+/)).toBeInTheDocument();
  const button = screen.queryByRole<HTMLButtonElement>("button", { name: /next/i });
  expect(Boolean(button && !button.disabled)).toBe(next);
});
