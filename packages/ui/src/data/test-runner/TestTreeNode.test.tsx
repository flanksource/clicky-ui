import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { TestTreeNode } from "./TestTreeNode";
import { TestRunnerProvider } from "./context";
import { createTestRunnerRegistry } from "./adapter";
import { emptyTestFilters } from "./filterState";
import type { Test } from "./types";

const ROOT_CAUSE =
  "Please note that Policy Allocations cannot be copied from the configured source allocation. [linked activity 0ed0e177-90af-4399-822c-c2925bad7aac]";

function renderRow(node: Test, onRerun?: (node: Test) => void) {
  return render(
    <TestRunnerProvider
      value={{
        tests: [node],
        selected: null,
        done: true,
        filters: emptyTestFilters(),
        expandAll: true,
        busy: {},
        adapters: createTestRunnerRegistry([]),
        onSelect: () => {},
        onFiltersChange: () => {},
        onExpandAllChange: () => {},
        ...(onRerun ? { onRerun } : {}),
      }}
    >
      <TestTreeNode node={node} selected={false} />
    </TestRunnerProvider>,
  );
}

describe("TestTreeNode count badges", () => {
  it("uses a neutral outline badge for aborted children", () => {
    renderRow({ name: "plan", children: [{ name: "not run", aborted: true, skipped: true }] });
    expect(screen.getByText("1").parentElement).toHaveClass("bg-transparent", "border-border", "text-foreground", "rounded-sm");
  });
  it("renders a failed count as a danger outline badge, not a filled pill", () => {
    renderRow({ name: "plan", children: [{ name: "broken", failed: true }] });
    const badge = screen.getByText("1").parentElement;
    expect(badge).toHaveClass("bg-transparent", "border-red-500", "rounded-sm");
    expect(badge).not.toHaveClass("bg-red-500", "rounded-full");
  });
  // A subtree of warnings only (a lint rule, a soft-failing suite) still has a
  // size worth showing; without a warned badge its row carried no count at all.
  it("shows a warned count on a container whose leaves are all warned", () => {
    const warnedLeaves = Array.from({ length: 3 }, (_, i) => ({ name: `w${i}`, warned: true }));
    renderRow({ name: "rule", children: warnedLeaves } as Test);
    expect(screen.getByText("3")).toBeTruthy();
  });
  // A container whose children all passed already says so with its green
  // outcome icon; a lone green count repeats it.
  it.each([1, 4])("shows no badge on a container whose %i children all passed", (count) => {
    const passedLeaves = Array.from({ length: count }, (_, i) => ({ name: `p${i}`, passed: true }));
    renderRow({ name: "step", children: passedLeaves } as Test);
    expect(screen.queryByText(String(count))).toBeNull();
  });
  it("keeps the passed count beside another status", () => {
    renderRow({ name: "plan", children: [{ name: "ok", passed: true }, { name: "ok2", passed: true }, { name: "broken", failed: true }] } as Test);
    expect([screen.getByText("2").parentElement?.className.includes("border-green-500"), screen.getByText("1").parentElement?.className.includes("border-red-500")]).toEqual([true, true]);
  });
});

describe("TestTreeNode message line", () => {
  it("renders an aborted skipped step with a neutral name and icon, preserving its reason", () => {
    renderRow({ name: "customer activity ManageBenefitLoanTermRates", aborted: true, skipped: true, message: "skipped (run aborted)" });
    expect(screen.getByText("customer activity ManageBenefitLoanTermRates")).toHaveClass("text-muted-foreground");
    expect(screen.getByRole("img", { name: "Aborted" })).toHaveClass("text-muted-foreground");
    expect(screen.getByText("skipped (run aborted)")).toHaveAttribute("title", "skipped (run aborted)");
  });
  it.each([{ pending: true }, { running: true }])("shows preparation messages for an active task %o", (flags) => {
    renderRow({ name: "Resolve schemas", framework: "task", message: "Waiting for Connect database", ...flags } as Test);
    expect(screen.getByText("Waiting for Connect database")).toBeTruthy();
  });
  it("renders a failed node's message under its name with the full text as the title", () => {
    renderRow({ name: "trace", failed: true, message: ROOT_CAUSE } as Test);
    const line = screen.getByText(ROOT_CAUSE);
    expect(line.closest("[title]")?.getAttribute("title")).toBe(ROOT_CAUSE);
    expect(screen.getByText("trace")).toBeTruthy();
  });

  it.each([
    ["warned", { warned: true }],
    ["skipped", { skipped: true }],
  ])("renders the message on a %s node", (_status, flags) => {
    renderRow({ name: "step", message: "Quality Check Required.", ...flags } as Test);
    expect(screen.getByText("Quality Check Required.")).toBeTruthy();
  });

  // A skip is intentional (an `if:` gate that read false), not a warning: its
  // name stays neutral grey, never the amber a warned row carries.
  it("renders a skipped node's name neutral, not amber", () => {
    renderRow({ name: "gated step", skipped: true, message: "if: x evaluated false" } as Test);
    const name = screen.getByText("gated step");
    expect(name.className).toContain("text-muted-foreground");
    expect(name.className).not.toMatch(/amber|yellow/);
  });

  it("does not render a message on a passed node", () => {
    renderRow({ name: "step", passed: true, message: "left over from a previous attempt" } as Test);
    expect(screen.queryByText("left over from a previous attempt")).toBeNull();
  });

  it("renders only the name when a failed node carries no message", () => {
    const { container } = renderRow({ name: "step", failed: true } as Test);
    expect(container.querySelectorAll("[title]").length).toBe(0);
  });
});

describe("TestTreeNode framework mark", () => {
  const spec = { name: "n", framework: "playwright", passed: true };

  it("draws the Playwright step mark for a fixture step and the test mark for a spec", () => {
    const step = renderRow({ ...spec, detail: { step: { id: "watch", kind: "playwright" } } } as Test);
    expect(step.container.querySelector('svg[aria-label="Playwright step"]')).not.toBeNull();
    step.unmount();
    const test = renderRow(spec as Test);
    expect(test.container.querySelector('svg[aria-label="Playwright"]')).not.toBeNull();
  });
});

describe("TestTreeNode duration", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.parse("2026-10-15T07:00:05Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("ticks a running task node from its started timestamp", () => {
    renderRow({ name: "install", framework: "task", running: true, started: "2026-10-15T07:00:00Z" } as Test);
    expect(screen.getByText("5.0s")).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText("7.0s")).toBeTruthy();
  });

  it("shows a running fixture step's timer where its rerun button would be", () => {
    const onRerun = vi.fn();
    const { container } = renderRow({ name: "sent", framework: "fixture", running: true, started: "2026-10-15T07:00:02Z" } as Test, onRerun);
    expect(screen.queryByRole("button", { name: "Rerun" })).toBeNull();
    expect(container.lastElementChild?.textContent).toBe("3.0s");
  });

  it("offers rerun once the step finished", () => {
    renderRow({ name: "sent", framework: "fixture", passed: true, duration: 3e9 } as Test, vi.fn());
    expect(screen.getByRole("button", { name: "Rerun" })).toBeTruthy();
  });

  it("shows a finished node's reported duration, not the time since it started", () => {
    renderRow({ name: "install", passed: true, started: "2026-10-15T07:00:00Z", duration: 1.5e9 } as Test);
    expect(screen.getByText("1.5s")).toBeTruthy();
    expect(screen.queryByText("5.0s")).toBeNull();
  });

  it("shows no duration for a running node that has neither started nor a duration", () => {
    const { container } = renderRow({ name: "install", running: true } as Test);
    expect(container.textContent).not.toMatch(/\d(ms|s)$/);
  });
});
