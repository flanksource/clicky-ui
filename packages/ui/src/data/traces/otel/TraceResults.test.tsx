import { fireEvent, render, screen, within } from "@testing-library/react";
import { ago } from "./result-model";
import { ResultTable } from "./TraceResults";
import type { SpanFilter, Summary } from "./api";
import { expect, it, vi } from "vitest";

it.each([
  [4_000, "4s ago"],
  [125_000, "2m ago"],
  [7_200_000, "2h ago"],
  [172_800_000, "2d ago"],
])("reads %d ms as %s", (ms, text) => {
  expect(ago(ms)).toBe(text);
});

const SESSION = "58373481-3d25-4773-af3e-7bbfc284b47c";
const trace = (traceId: string, operation: string, extra: Partial<Summary> = {}): Summary => ({
  traceId, operation, service: "gavel", startedAt: "2026-11-30T12:08:30Z", durationMs: 1_000, spanCount: 3, errors: 0, services: ["gavel"], ...extra,
});
const renderTable = (traces: Summary[], value: SpanFilter = {}, onChange = vi.fn()) =>
  render(<ResultTable traces={traces} href={id => `/t/${id}`} now={Date.parse("2026-11-30T12:10:00Z")} filter={{ value, onChange }} />);

const tagged = trace("t1", "GET /orders", {
  service: "checkout", scope: "example-http",
  tags: { "http.method": "GET" }, processTags: { "host.name": "web-0" },
});

it("shows each trace's root service, scope and span tags, keeping process tags hidden until chosen in the column menu", async () => {
  renderTable([tagged]);
  const table = within(screen.getByRole("table"));
  expect(table.getAllByRole("columnheader").map(header => header.textContent?.replace("↕", ""))).toEqual(["Started", "Trace", "Duration", "Spans", "Service", "Scope", "Tags"]);
  const row = within(table.getAllByRole("row")[1]!);
  expect([row.getByText("checkout"), row.getByText("example-http"), row.getByText("http.method")].every(Boolean)).toBe(true);
  expect(table.queryByText("host.name")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Open column menu" }));
  fireEvent.click(await screen.findByRole("checkbox", { name: "Process tags" }));
  expect(within(screen.getByRole("table")).getByText("host.name")).toBeInTheDocument();
});

it("filters the search by a tag's key=value when its include action is chosen, keeping the attributes already filtered", async () => {
  const onChange = vi.fn();
  renderTable([tagged], { attributes: { "db.system=postgresql": "exclude" } }, onChange);
  fireEvent.mouseEnter(screen.getByText("http.method"));
  fireEvent.click(await screen.findByRole("button", { name: "Include http.method=GET" }));
  expect(onChange).toHaveBeenLastCalledWith({ attributes: { "db.system=postgresql": "exclude", "http.method=GET": "include" } });
});

it("lists traces in the given order without grouping them by AI session", () => {
  renderTable([
    trace("a1", "invoke_agent review", { session: SESSION }),
    trace("h1", "GET /health"),
    trace("a2", "invoke_agent review", { session: SESSION }),
  ]);
  const table = within(screen.getByRole("table"));
  expect(table.queryAllByText(/AI session/)).toEqual([]);
  expect(table.queryAllByRole("button", { expanded: true })).toEqual([]);
  const ids = screen.getAllByRole("row").map(row => row.querySelector("a")?.getAttribute("href")?.slice("/t/".length)).filter(Boolean);
  expect(ids).toEqual(["a1", "h1", "a2"]);
});

it.each([
  ["operation", "GET /orders", { operations: { "GET /orders": "exclude" } }],
  ["service", "checkout", { services: { api: "include", checkout: "exclude" } }],
  ["scope", "example-http", { attributes: { "otel.scope.name=example-http": "exclude" } }],
])("excludes a trace's %s from its cell", async (_, text, next) => {
  const onChange = vi.fn();
  renderTable([{ ...tagged, tags: { "otel.scope.name": "example-http" } }], { services: { api: "include" } }, onChange);
  const cell = screen.getAllByText(text).find(node => node.closest("td") && !node.closest("[data-tag]"))!;
  fireEvent.mouseEnter(cell);
  const button = await screen.findByRole("button", { name: `Exclude ${text}` });
  fireEvent.click(button);
  expect(onChange).toHaveBeenLastCalledWith(next);
});

it("offers no filter on a scope the spans do not keep as an attribute", () => {
  renderTable([tagged]);
  fireEvent.mouseEnter(screen.getByText("example-http"));
  expect(screen.queryByRole("button", { name: "Exclude example-http" })).not.toBeInTheDocument();
});

it("shows the operation without the trace's ID", () => {
  renderTable([trace("0123456789abcdef", "GET /orders")]);
  expect(screen.queryByText("01234567")).not.toBeInTheDocument();
});
