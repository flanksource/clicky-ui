// The fixture step header, failure callout and wait conditions, rendered through
// the detail panel the way a host shows a gavel fixture node.

import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import {
  createTestRunnerRegistry,
  emptyTestFilters,
  TestDetailPanel,
  TestRunnerProvider,
  type Test,
  type TestNodeAdapter,
  type TestRunnerContext,
} from "../test-runner";
import { verificationAdapters } from "./adapters";

/** Renders `selected` in the detail panel, with a host's `extra` adapters registered ahead of the verification ones. */
function renderDetail(selected: Test, extra: TestNodeAdapter[] = []) {
  const context: TestRunnerContext = {
    tests: [selected],
    selected,
    done: true,
    filters: emptyTestFilters(),
    expandAll: null,
    busy: {},
    adapters: createTestRunnerRegistry([...extra, ...verificationAdapters().adapters]),
    onSelect: () => {},
    onFiltersChange: () => {},
    onExpandAllChange: () => {},
  };
  return render(
    <TestRunnerProvider value={context}>
      <TestDetailPanel />
    </TestRunnerProvider>,
  );
}

const query = <T extends Element>(selector: string) => document.querySelector<T>(selector);
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
afterEach(() => {
  if (clipboardDescriptor) Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
  else Reflect.deleteProperty(navigator, "clipboard");
});

const ORIGIN = {
  file: "pr/ui/testdata/todo-lifecycle/codex.fixture.yaml",
  section_path: "todo lifecycle (codex cli, aimock)",
  kind: "step",
  row_index: 8,
};

const INTERNAL_KEY = "fixtures/todo-lifecycle||file|table:0|row:0|ordinal:7";

const watchNode: Test = {
  name: "watch",
  framework: "fixture",
  passed: true,
  detail: {
    key: INTERNAL_KEY,
    name: "watch",
    kind: "command",
    state: "passed",
    origin: ORIGIN,
    started_at: "2026-10-18T09:00:04Z",
    finished_at: "2026-10-18T09:00:08Z",
    duration: 4_583_837_958,
  },
};

describe("fixture execution header", () => {
  it("renders file, step number, section, kind, state and timing for a progress-only node", () => {
    renderDetail(watchNode);
    const header = within(query("[data-execution-header]")!);
    const file = header.getByText("codex.fixture.yaml");
    expect(file).toHaveAttribute("title", ORIGIN.file);
    expect(header.getByText("step #8 · todo lifecycle (codex cli, aimock)")).toBeInTheDocument();
    expect(header.getByText("command")).toBeInTheDocument();
    expect(header.getByText("passed")).toBeInTheDocument();
    expect(header.getByText("09:00:04 → 09:00:08")).toBeInTheDocument();
    expect(header.getByText("4.6s")).toBeInTheDocument();
  });

  it("does not show the internal key or fall back to the raw tree when every field is consumed", () => {
    renderDetail(watchNode);
    expect(document.body).not.toHaveTextContent(INTERNAL_KEY);
    expect(document.body).not.toHaveTextContent("8 keys");
    expect(query("[data-raw-detail]")).toBeNull();
  });

  it("keeps fields the header does not consume under a collapsed Raw detail", () => {
    renderDetail({ ...watchNode, detail: { ...(watchNode.detail as object), recordings: ["trace.zip"] } });
    const raw = query<HTMLDetailsElement>("[data-raw-detail]")!;
    expect(raw.open).toBe(false);
    expect(within(raw).getByText("recordings")).toBeInTheDocument();
    expect(raw).not.toHaveTextContent(INTERNAL_KEY);
  });

  it("uses the source line when there is no row index", () => {
    renderDetail({ ...watchNode, detail: { kind: "command", origin: { file: "a/b.fixture.yaml", line: 42 } } });
    expect(within(query("[data-execution-header]")!).getByText("line 42")).toBeInTheDocument();
  });

  it("leaves a fixture parent with children on the default body", () => {
    renderDetail({ name: "table", framework: "fixture", passed: true, children: [watchNode], detail: { name: "table" } });
    expect(query("[data-execution-header]")).toBeNull();
  });
});

const FAIL_WHEN = "run.state in ['failed', 'cancelled']";
const CAUSE = "aimock: no scenario rule matched this request\n  model: gpt-5";
const CONDITION = "wait failWhen run.state in ['failed', 'cancelled'] is true";

function failedWait(overrides: { message?: string; wait?: Record<string, unknown>; step?: Record<string, unknown> } = {}): Test {
  return {
    name: "triaged",
    framework: "fixture",
    failed: true,
    message: overrides.message ?? `${CAUSE}\n(${CONDITION})`,
    context: { cel_expression: FAIL_WHEN },
    detail: {
      key: INTERNAL_KEY,
      step: { id: "triaged", kind: "todo" },
      kind: "todo",
      state: "failed",
      origin: ORIGIN,
      outputs: { run: { state: "failed", error: CAUSE } },
      wait: {
        policy: { until: "run.state == 'completed'", failWhen: FAIL_WHEN, interval: "1s", timeout: "1m30s" },
        outcome: "failed",
        durationMs: 19,
        expression: FAIL_WHEN,
        cause: CAUSE,
        outputs: { run: { state: "failed", error: CAUSE } },
        ...overrides.wait,
      },
      ...overrides.step,
    },
  };
}

describe("fixture failed wait", () => {
  it("labels the CEL check failWhen, not expression, when the failWhen condition decided", () => {
    renderDetail(failedWait());
    const expectation = within(query("[data-expectation]")!);
    expect(expectation.getByText("failWhen")).toBeInTheDocument();
    expect(expectation.queryByText("expression")).not.toBeInTheDocument();
  });

  it("labels the CEL check until when the until condition decided", () => {
    renderDetail(failedWait({ wait: { outcome: "timeout", expression: "run.state == 'completed'" } }));
    expect(within(query("[data-expectation]")!).getByText("until")).toBeInTheDocument();
  });

  it("shows the cause as error details, once, with the condition line after it", () => {
    renderDetail(failedWait());
    const callout = query("[data-failure-callout]")!;
    expect(callout.querySelector("[data-error-details]")).not.toBeNull();
    expect(within(callout).getByText("Step failed")).toBeInTheDocument();
    expect(callout.textContent?.match(/aimock: no scenario rule matched/g)).toHaveLength(1);
    expect(callout.textContent?.indexOf("aimock")).toBeLessThan(callout.textContent!.indexOf("wait failWhen"));
  });

  it("leads with the wait cause when the message holds only the condition line", () => {
    renderDetail(failedWait({ message: CONDITION }));
    const message = within(query("[data-failure-callout]")!).getByText(/aimock: no scenario rule matched/);
    expect(message.textContent).toBe(`${CAUSE}\n${CONDITION}`);
  });

  it("copies the failure with the places on disk a host's adapter names", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const runFile = "/repo/.gavel/run-2026-11-30T12-57-23Z.json";
    const store = { label: "Record store d365", value: "/repo/.gavel/records/d365.db" };
    renderDetail(failedWait({ message: CONDITION }), [{ id: "host-references", match: () => true, copy: () => ({ source: runFile, references: [store] }) }]);
    const callout = within(query("[data-failure-callout]")!);
    expect(callout.getByText("More details")).toBeInTheDocument();
    fireEvent.click(callout.getByRole("button", { name: "Copy error details" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0]![0]).toContain(["Context:", `Full results: ${runFile}`, `${store.label}: ${store.value}`].join("\n"));
  });

  it("copies the failure with its Copy button and offers no empty expander", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderDetail(failedWait({ message: CONDITION }));
    const callout = within(query("[data-failure-callout]")!);
    expect(callout.queryByText("More details")).toBeNull();
    fireEvent.click(callout.getByRole("button", { name: "Copy error details" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText.mock.calls[0]![0]).toMatch(new RegExp(`^Step failed: ${escapeRegExp(CAUSE)}\\n${escapeRegExp(CONDITION)}\\n`));
  });

  it("marks failWhen as the deciding condition and drops the one-line JSON output", () => {
    renderDetail(failedWait());
    expect(query("[data-wait-output]")).toBeNull();
    expect(query("[data-wait-condition=failWhen]")).toHaveTextContent("Failed");
    expect(query("[data-wait-condition=until]")).not.toHaveTextContent("Failed");
  });

  it("opens the wait details when the outcome is not satisfied", () => {
    renderDetail(failedWait());
    expect(query<HTMLDetailsElement>('[data-step-section="wait"] details')!.open).toBe(true);
  });

  it("switches to the Outputs tab from View outputs", () => {
    renderDetail(failedWait());
    fireEvent.click(screen.getByRole("button", { name: "View outputs" }));
    expect(screen.getByRole("tab", { name: "Outputs" })).toHaveAttribute("aria-selected", "true");
    expect(query('[data-step-section="outputs"]')).not.toBeNull();
  });

  it("renders wait outputs inline, collapsed to depth 1, when there is no Outputs tab", () => {
    const node = failedWait();
    const detail = { ...(node.detail as Record<string, unknown>) };
    delete detail.outputs;
    renderDetail({ ...node, detail });
    expect(screen.queryByRole("button", { name: "View outputs" })).not.toBeInTheDocument();
    const outputs = within(query("[data-wait-outputs]")!);
    expect(outputs.getByText("run")).toBeInTheDocument();
    expect(outputs.queryByText("state")).not.toBeInTheDocument();
  });
});

describe("fixture satisfied wait", () => {
  it("keeps the wait details closed", () => {
    const node = failedWait({ wait: { outcome: "satisfied", expression: "run.state == 'completed'", cause: undefined } });
    renderDetail({ ...node, failed: false, passed: true, message: "" });
    expect(query<HTMLDetailsElement>('[data-step-section="wait"] details')!.open).toBe(false);
    expect(query("[data-wait-condition=until]")).toHaveTextContent("Satisfied");
  });
});
