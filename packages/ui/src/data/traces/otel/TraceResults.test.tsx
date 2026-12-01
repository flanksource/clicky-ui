import { fireEvent, render, screen, within } from "@testing-library/react";
import { ago, niceStep } from "./result-model";
import { ResultTable } from "./TraceResults";
import type { Modes, Summary } from "./api";
import { expect, it, vi } from "vitest";

const { downloadText } = vi.hoisted(() => ({ downloadText: vi.fn() }));
vi.mock("../../../jvm/threads/download-text", () => ({ downloadText }));

it.each([
  [4_000, "4s ago"],
  [125_000, "2m ago"],
  [7_200_000, "2h ago"],
  [172_800_000, "2d ago"],
])("reads %d ms as %s", (ms, text) => {
  expect(ago(ms)).toBe(text);
});

it.each([
  [7_300, 4, 2_000],
  [100, 4, 50],
  [0.9, 4, 0.5],
])("steps an axis of %d into about %d round steps of %d", (total, ticks, step) => {
  expect(niceStep(total, ticks)).toBeCloseTo(step);
});

const SESSION = "58373481-3d25-4773-af3e-7bbfc284b47c";
const trace = (traceId: string, operation: string, extra: Partial<Summary> = {}): Summary => ({
  traceId, operation, service: "gavel", startedAt: "2026-11-30T12:08:30Z", durationMs: 1_000, spanCount: 3, errors: 0, services: ["gavel"], ...extra,
});
const renderTable = (traces: Summary[], attributes: Modes = {}, onAttributesChange = vi.fn()) =>
  render(<ResultTable traces={traces} href={id => `/t/${id}`} onOpen={() => {}} now={Date.parse("2026-11-30T12:10:00Z")} attributeFilter={{ attributes, onChange: onAttributesChange }} />);

const tagged = trace("t1", "GET /orders", {
  service: "checkout", scope: "example-http",
  tags: { "http.method": "GET" }, processTags: { "host.name": "web-0" },
});

it("shows each trace's root service, scope and span tags, keeping process tags hidden until chosen in the column menu", async () => {
  renderTable([tagged]);
  const table = within(screen.getByRole("table"));
  expect(table.getAllByRole("columnheader").map(header => header.textContent?.replace("↕", ""))).toEqual(["Trace", "Service", "Scope", "Tags", "Started", "Duration", "Spans"]);
  const row = within(table.getAllByRole("row")[1]!);
  expect([row.getByText("checkout"), row.getByText("example-http"), row.getByText("http.method")].every(Boolean)).toBe(true);
  expect(table.queryByText("host.name")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Open column menu" }));
  fireEvent.click(await screen.findByRole("checkbox", { name: "Process tags" }));
  expect(within(screen.getByRole("table")).getByText("host.name")).toBeInTheDocument();
});

const quoted = trace("q1", 'SELECT "a", b');
it.each([
  ["JSON", "traces.json", JSON.stringify([tagged, quoted], null, 2)],
  ["CSV", "traces.csv", [
    "traceId,operation,service,scope,startedAt,durationMs,spanCount,errors,services,tags,processTags",
    "t1,GET /orders,checkout,example-http,2026-11-30T12:08:30Z,1000,3,0,gavel,http.method=GET,host.name=web-0",
    'q1,"SELECT ""a"", b",gavel,,2026-11-30T12:08:30Z,1000,3,0,gavel,,',
  ].join("\n")],
])("downloads the listed traces as %s from the column menu", async (label, fileName, text) => {
  downloadText.mockClear();
  renderTable([tagged, quoted]);
  fireEvent.click(screen.getByRole("button", { name: "Open column menu" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: label }));
  expect(downloadText).toHaveBeenCalledExactlyOnceWith(fileName, text);
});

it("filters the search by a tag's key=value when its include action is chosen, keeping the attributes already filtered", async () => {
  const onAttributesChange = vi.fn();
  renderTable([tagged], { "db.system=postgresql": "exclude" }, onAttributesChange);
  fireEvent.mouseEnter(screen.getByText("http.method"));
  fireEvent.click(await screen.findByRole("button", { name: "Include http.method=GET" }));
  expect(onAttributesChange).toHaveBeenLastCalledWith({ "db.system=postgresql": "exclude", "http.method=GET": "include" });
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
  const ids = screen.getAllByRole("row").map(row => row.querySelector("code")?.textContent).filter(Boolean);
  expect(ids).toEqual(["a1", "h1", "a2"]);
});
