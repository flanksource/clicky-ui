import { render, screen, within } from "@testing-library/react";
import { ago, niceStep } from "./result-model";
import { ResultTable } from "./TraceResults";
import type { Summary } from "./api";
import { expect, it } from "vitest";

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
const renderTable = (traces: Summary[]) =>
  render(<ResultTable traces={traces} href={id => `/t/${id}`} onOpen={() => {}} now={Date.parse("2026-11-30T12:10:00Z")} />);

it("groups the AI calls of one session under that session, and the other traces under their own header", () => {
  renderTable([
    trace("a1", "invoke_agent review", { session: SESSION, durationMs: 2_000, errors: 1 }),
    trace("h1", "GET /health"),
    trace("a2", "invoke_agent review", { session: SESSION, durationMs: 3_000 }),
  ]);
  const session = screen.getByRole("button", { name: /AI session 58373481/ });
  expect(session).toHaveAttribute("aria-expanded", "true");
  expect(session.closest("td")).toHaveTextContent("2 AI calls · 5.00 s · 1 error");
  expect(screen.getByRole("button", { name: /Outside AI sessions/ }).closest("td")).toHaveTextContent("1 trace");
  const rows = screen.getAllByRole("row").map(row => row.textContent ?? "");
  const sessionRow = rows.findIndex(text => text.includes("AI session 58373481"));
  const outsideRow = rows.findIndex(text => text.includes("Outside AI sessions"));
  expect(rows.slice(sessionRow + 1, outsideRow).map(text => text.match(/a\d|h\d/)?.[0])).toEqual(["a1", "a2"]);
});

it("keeps the traces ungrouped when none belongs to an AI session", () => {
  renderTable([trace("h1", "GET /health"), trace("h2", "GET /orders")]);
  expect(screen.queryByRole("button", { name: /Outside AI sessions/ })).not.toBeInTheDocument();
  expect(within(screen.getByRole("table")).getByText("GET /orders")).toBeInTheDocument();
});
