import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Summary } from "./api";
import { durationAxis, marksOf, timeLabel } from "./result-model";
import { Scatter } from "./TraceScatter";

afterEach(() => localStorage.clear());

const start = Date.parse("2026-11-30T12:00:00Z");
const trace = (traceId: string, seconds: number, durationMs: number, extra: Partial<Summary> = {}): Summary => ({
  traceId, operation: `GET /${traceId}`, service: "checkout", startedAt: new Date(start + seconds * 1000).toISOString(), durationMs, spanCount: 3, errors: 0, services: ["checkout"], ...extra,
});
const show = (traces: Summary[], onOpen = vi.fn()) => ({ onOpen, ...render(<Scatter traces={traces} onOpen={onOpen} href={id => `/t/${id}`} />) });
const marks = () => within(screen.getByRole("group", { name: /^Traces by start time/ })).getAllByRole("button");

describe("the duration axis", () => {
  it.each([
    ["an outlier", [1, 2, 60_000], [1, 100, 10_000]],
    ["durations close together", [900, 1_100], [1_000]],
    ["durations with no round one between them", [3_000, 3_100], [3_100]],
    ["no duration at all", [0, 0], [1]],
  ])("has at most four round ticks for %s", (_, durations, ticks) => {
    const axis = durationAxis(durations);
    expect(axis.ticks.map(ms => Number(ms.toPrecision(3)))).toEqual(ticks);
    expect(axis.ticks.every(ms => axis.at(ms) >= 0 && axis.at(ms) <= 1)).toBe(true);
  });

  it("keeps quick traces apart beside a slow one", () => {
    const { at } = durationAxis([1, 10, 60_000]);
    expect(at(10) - at(1)).toBeGreaterThan(0.15);
  });
});

it.each([[60_000, /:\d\d:/], [3_600_000, /^\D*\d+:\d\d\D*$/], [2 * 86_400_000, /30/]])("labels a time over %d ms with what tells it apart", (span, text) => {
  expect(timeLabel(new Date(2026, 10, 30, 12, 0, 5).getTime(), span)).toMatch(text);
});

it("joins the traces drawn within reach of each other", () => {
  const traces = [trace("a", 0, 1), trace("b", 1, 1), trace("c", 60, 1)];
  expect(marksOf(traces, ({ startedAt }) => ({ x: (Date.parse(startedAt) - start) / 1000, y: 0 }), 12).map(mark => mark.traces.map(({ traceId }) => traceId))).toEqual([["a", "b"], ["c"]]);
});

it("is one tab stop whose arrow keys move between traces, each named on focus", () => {
  const { onOpen } = show([trace("a", 0, 10), trace("b", 300, 10, { errors: 2 }), trace("c", 600, 10)]);
  expect(marks().map(mark => mark.tabIndex)).toEqual([0, -1, -1]);
  marks()[0]!.focus();
  fireEvent.keyDown(marks()[0]!, { key: "ArrowRight" });
  expect(marks()[1]).toHaveFocus();
  expect(marks().map(mark => mark.tabIndex)).toEqual([-1, 0, -1]);
  expect(screen.getByRole("tooltip")).toHaveTextContent(/GET \/b.*checkout.*10 ms.*3 spans.*2 errors/);
  fireEvent.keyDown(marks()[1]!, { key: "End" });
  expect(marks()[2]).toHaveFocus();
  fireEvent.click(marks()[2]!);
  expect(onOpen).toHaveBeenCalledExactlyOnceWith("c");
});

it("lists the traces of a cluster, slowest first, and opens the one chosen", () => {
  const { onOpen } = show([trace("a", 0, 10), trace("b", 0, 10.5, { errors: 1 }), trace("c", 600, 10)]);
  expect(marks()[0]).toHaveAccessibleName(/^2 traces, .*1 with errors/);
  fireEvent.click(marks()[0]!);
  const links = within(screen.getByRole("dialog", { name: "2 traces" })).getAllByRole("link");
  expect(links.map(link => link.getAttribute("href"))).toEqual(["/t/b", "/t/a"]);
  fireEvent.click(links[0]!);
  expect(onOpen).toHaveBeenCalledExactlyOnceWith("b");
});

it("says it plots this page only, and what its colours mean", () => {
  show([trace("a", 0, 10, { errors: 1 }), trace("b", 600, 10)]);
  expect(screen.getByText(/^loaded: 2 traces/)).toBeInTheDocument();
  expect(screen.getByText("1 with errors")).toBeInTheDocument();
});

it("collapses the graph and remembers it", () => {
  const { unmount } = show([trace("a", 0, 10)]);
  const toggle = () => screen.getByRole("button", { name: "Duration over time" });
  const drawn = () => screen.queryAllByRole("button", { name: /^GET \/a/ }).length;
  expect([toggle().getAttribute("aria-expanded"), drawn()]).toEqual(["true", 1]);
  fireEvent.click(toggle());
  expect([toggle().getAttribute("aria-expanded"), drawn()]).toEqual(["false", 0]);
  unmount();
  show([trace("a", 0, 10)]);
  expect(drawn()).toBe(0);
});
