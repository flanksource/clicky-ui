import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { TestRunner } from "./TestRunner";
import { createTestRunnerRegistry } from "./adapter";
import { emptyTestFilters, type TestFilters } from "./filterState";
import { filterTests } from "./status";
import type { Test } from "./types";
import {
  completedTests,
  setupAdapter,
} from "./TestRunner.fixtures";

function Harness({
  tests = completedTests,
  adapters,
  title,
  showSummary,
  hideHeader,
  collapseOnPass,
}: {
  tests?: Test[];
  adapters?: ReturnType<typeof createTestRunnerRegistry>;
  title?: ReactNode;
  showSummary?: boolean;
  hideHeader?: boolean;
  collapseOnPass?: (node: Test) => boolean;
}) {
  const [selected, setSelected] = useState<Test | null>(null);
  const [filters, setFilters] = useState<TestFilters>(emptyTestFilters());
  const [expandAll, setExpandAll] = useState<boolean | null>(null);
  const visible = filterTests(tests, filters.status, filters.framework);
  return (
    <TestRunner
      tests={visible}
      selected={selected}
      filters={filters}
      expandAll={expandAll}
      done
      now={0}
      startTime={0}
      endTime={1000}
      onSelect={setSelected}
      onFiltersChange={setFilters}
      onExpandAllChange={setExpandAll}
      {...(adapters ? { adapters } : {})}
      {...(title !== undefined ? { title } : {})}
      {...(showSummary !== undefined ? { showSummary } : {})}
      {...(hideHeader !== undefined ? { hideHeader } : {})}
      {...(collapseOnPass ? { collapseOnPass } : {})}
    />
  );
}

// ControlledHarness mirrors the active detail tab into host state via
// activeTab/onTabChange, the contract a router-backed host uses to put the tab
// in the URL.
function ControlledHarness({ initialTab = "detail" }: { initialTab?: string }) {
  const [selected, setSelected] = useState<Test | null>(null);
  const [filters, setFilters] = useState<TestFilters>(emptyTestFilters());
  const [expandAll, setExpandAll] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const visible = filterTests(completedTests, filters.status, filters.framework);
  return (
    <>
      <span data-testid="active-tab">{activeTab}</span>
      <TestRunner
        tests={visible}
        selected={selected}
        filters={filters}
        expandAll={expandAll}
        done
        now={0}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelect={setSelected}
        onFiltersChange={setFilters}
        onExpandAllChange={setExpandAll}
        adapters={createTestRunnerRegistry([setupAdapter])}
      />
    </>
  );
}

const tree = () => screen.getByRole("tree");

describe("TestRunner", () => {
  it("hides adapter-selected children without changing result counts or details", () => {
    const child: Test = { name: "captured observation", failed: true };
    const parent: Test = { name: "issue policy", children: [child], detail: { policy: "POL-001" } };
    render(<Harness tests={[parent]} adapters={createTestRunnerRegistry([{
      id: "leaf-navigation", match: () => true, treeChildren: () => [],
    }])} />);
    const row = within(tree()).getByText("issue policy").closest('[role="treeitem"]')!;
    expect(within(tree()).queryByText(child.name)).not.toBeInTheDocument();
    expect(row).not.toHaveAttribute("aria-expanded");
    expect(screen.getByText("1 test")).toBeInTheDocument();
    expect(document.querySelector('[data-summary-outcome="failed"]')).toHaveAttribute("aria-label", "1 failed");
    fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
    expect(within(tree()).queryByText(child.name)).not.toBeInTheDocument();
    fireEvent.click(within(tree()).getByText("issue policy"));
    expect(screen.getByText("POL-001")).toBeInTheDocument();
    expect(parent.children).toEqual([child]);
  });

  describe("collapseOnPass", () => {
    const step: Test = { name: "Initialize runtime", passed: true };
    const before = (state: Partial<Test>): Test => ({ name: "Before", children: [step], ...state });
    const isBefore = (node: Test) => node.name === "Before";
    const stepShown = () => within(tree()).queryByText("Initialize runtime") !== null;

    it("keeps a picked node open while it runs and closes it once it passes", () => {
      const { rerender } = render(<Harness tests={[before({ running: true })]} collapseOnPass={isBefore} />);
      const running = stepShown();
      rerender(<Harness tests={[before({ passed: true })]} collapseOnPass={isBefore} />);
      expect({ running, passed: stepShown() }).toEqual({ running: true, passed: false });
    });

    it("starts a node that already passed closed, keeps it out of Expand all, and still opens it on click", () => {
      render(<Harness tests={[before({ passed: true })]} collapseOnPass={isBefore} />);
      const initially = stepShown();
      fireEvent.click(screen.getByRole("button", { name: "Expand all" }));
      const afterExpandAll = stepShown();
      fireEvent.click(within(tree()).getByText("Before").closest('[role="treeitem"]')!.querySelector("button")!);
      expect({ initially, afterExpandAll, afterClick: stepShown() }).toEqual({ initially: false, afterExpandAll: false, afterClick: true });
    });

    it("leaves a failed node open", () => {
      const { rerender } = render(<Harness tests={[before({ running: true })]} collapseOnPass={isBefore} />);
      rerender(<Harness tests={[before({ failed: true })]} collapseOnPass={isBefore} />);
      expect(stepShown()).toBe(true);
    });
  });

  it("renders the test forest and the empty detail state", () => {
    render(<Harness />);
    expect(within(tree()).getByText(/acme \/ api \/ auth/)).toBeInTheDocument();
    expect(screen.getByText("Select a test to view its details.")).toBeInTheDocument();
  });

  it("opens failing branches by default so the failing leaf is visible", () => {
    render(<Harness />);
    // auth contains a failing leaf, so it (and the failing child) render without
    // any manual expansion.
    expect(within(tree()).getByText(/rejects bad password/)).toBeInTheDocument();
  });

  it("shows the default detail body with failure info when a node is selected", () => {
    render(<Harness />);
    fireEvent.click(within(tree()).getByText(/rejects bad password/));
    expect(screen.getByText("login should reject an incorrect password")).toBeInTheDocument();
    expect(screen.getByText("status 401 Unauthorized")).toBeInTheDocument();
  });

  it("lets a registered adapter override the body and add a tab", () => {
    render(<Harness adapters={createTestRunnerRegistry([setupAdapter])} />);
    fireEvent.click(within(tree()).getByText("setup"));
    expect(screen.getByText("Custom setup panel")).toBeInTheDocument();
    // The adapter contributes a Context tab alongside the built-in Detail tab.
    expect(screen.getByRole("tab", { name: "Context" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Detail" })).toBeInTheDocument();
  });

  it("filters the tree to only failing branches when Failed is included", () => {
    render(<Harness />);
    // The facets live in the tree toolbar, beside expand/collapse, which sits
    // above the semantic tree rather than inside it.
    fireEvent.click(screen.getByRole("button", { name: /^Status/ }));
    fireEvent.click(within(screen.getByRole("menu", { name: "Status" })).getByText("Failed"));
    expect(within(tree()).queryByText(/issues a refund/)).not.toBeInTheDocument();
    expect(within(tree()).getByText(/rejects bad password/)).toBeInTheDocument();
  });

  it("narrows even a small forest to the tests whose name matches the text filter", () => {
    render(<Harness />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Filter tests" }), {
      target: { value: "refund" },
    });
    expect(within(tree()).getByText(/issues a refund/)).toBeInTheDocument();
    expect(within(tree()).queryByText(/rejects bad password/)).not.toBeInTheDocument();
  });

  it("renders structured detail keys and expands nested row values", () => {
    render(<Harness tests={[{
      name: "imports policy rows", framework: "fixture", passed: true,
      detail: { summary: { total: 2 }, rows: [{ policyNumber: "POL-001" }, { policyNumber: "POL-002" }] },
    }]} />);
    fireEvent.click(within(tree()).getByText("imports policy rows"));
    expect(screen.getByText("Detail")).toBeInTheDocument();
    expect(screen.getByText("summary")).toBeInTheDocument();
    expect(screen.getByText("rows")).toBeInTheDocument();
    expect(screen.queryByText("POL-002")).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Expand value" })[1]!);
    expect(screen.getByText("POL-002")).toBeInTheDocument();
  });

  it("renders every root of a small grouped forest", () => {
    render(<Harness tests={Array.from({ length: 4 }, (_, index) => ({
      name: `group ${index}`, children: [{ name: `case ${index}`, passed: true }],
    }))} />);
    expect(within(tree()).getAllByText(/^group \d$/).map((element) => element.textContent)).toEqual([
      "group 0", "group 1", "group 2", "group 3",
    ]);
  });

  it("switches the detail tab from internal state when uncontrolled", () => {
    render(<Harness adapters={createTestRunnerRegistry([setupAdapter])} />);
    fireEvent.click(within(tree()).getByText("setup"));
    // Starts on the built-in Detail tab.
    expect(screen.getByText("Custom setup panel")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Context" }));
    expect(screen.getByText(/Context tab for/)).toBeInTheDocument();
  });

  it("renders the default Test Results title and the run summary", () => {
    render(<Harness />);
    expect(screen.getByText("Test Results")).toBeInTheDocument();
    expect(screen.getByText(/\d+ tests/)).toBeInTheDocument();
  });

  it("omits the title when title is null and the summary when showSummary is false", () => {
    render(<Harness title={null} showSummary={false} />);
    // A host that owns the title/summary in its own header (e.g. a dialog) embeds
    // the runner with both suppressed so they are not duplicated.
    expect(screen.queryByText("Test Results")).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+ tests/)).not.toBeInTheDocument();
  });

  it("renders a custom title node in place of the default", () => {
    render(<Harness title={<span>My Run</span>} />);
    expect(screen.getByText("My Run")).toBeInTheDocument();
    expect(screen.queryByText("Test Results")).not.toBeInTheDocument();
  });

  it("renders no header bar at all when hideHeader is set", () => {
    render(<Harness hideHeader />);
    // No title, no summary, no filter facets — a host renders its own combined
    // header instead (e.g. a dialog embedding TestRunSummary + filters itself).
    expect(screen.queryByText("Test Results")).not.toBeInTheDocument();
    expect(screen.queryByText(/\d+ tests/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Status/ })).not.toBeInTheDocument();
    // The tree/detail split still renders underneath.
    expect(tree()).toBeInTheDocument();
  });

  it("renders the header bar by default when hideHeader is omitted", () => {
    render(<Harness />);
    expect(screen.getByText("Test Results")).toBeInTheDocument();
  });

  describe("in a container narrower than the split needs", () => {
    const PHONE_WIDTH = 390;
    afterEach(() => vi.restoreAllMocks());

    it("shows the tree alone, then the selected test's detail with a way back", () => {
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
        width: PHONE_WIDTH,
      } as DOMRect);
      render(<Harness />);
      expect(screen.queryByText("Select a test to view its details.")).toBeNull();

      fireEvent.click(within(tree()).getByText(/rejects bad password/));
      expect(screen.queryByRole("tree")).toBeNull();
      expect(screen.getByText("status 401 Unauthorized").textContent).toBe(
        "status 401 Unauthorized",
      );

      fireEvent.click(screen.getByRole("button", { name: "Back to results" }));
      expect(within(tree()).getByText(/rejects bad password/).textContent).toMatch(
        /rejects bad password/,
      );
    });
  });

  it("renders the host-controlled tab and reports clicks via onTabChange", () => {
    render(<ControlledHarness initialTab="context" />);
    fireEvent.click(within(tree()).getByText("setup"));
    // The host's activeTab ("context") drives the rendered body, not internal state.
    expect(screen.getByText(/Context tab for/)).toBeInTheDocument();
    expect(screen.queryByText("Custom setup panel")).not.toBeInTheDocument();
    // Clicking Detail bubbles up to the host, which flips its state to "detail".
    fireEvent.click(screen.getByRole("tab", { name: "Detail" }));
    expect(screen.getByTestId("active-tab")).toHaveTextContent("detail");
    expect(screen.getByText("Custom setup panel")).toBeInTheDocument();
  });
});
