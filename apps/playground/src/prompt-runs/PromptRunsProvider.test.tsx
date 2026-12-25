import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { PromptRunsProvider } from "./PromptRunsProvider";
import { fetchPromptRuns, type PromptRun } from "./prompt-runs-api";

vi.mock("./prompt-runs-api", async importOriginal => ({
  ...await importOriginal<typeof import("./prompt-runs-api")>(),
  fetchPromptRuns: vi.fn(),
}));
vi.mock("./RunPromptDialog", () => ({
  RunPromptDialog: ({ onStarted }: { onStarted: (run: PromptRun) => void }) =>
    <button onClick={() => onStarted({ runId: "new-run", promptName: "Spelling", state: "running", page: "welcome", anchor: "a" } as PromptRun)}>Start run</button>,
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

const run = (state: PromptRun["state"], runId = "old-run") => ({ runId, promptName: "Review", state, page: "welcome", anchor: "a" }) as PromptRun;
const tick = () => act(async () => { await vi.advanceTimersByTimeAsync(3000); });

it("announces a run that was already going when the page loaded", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(fetchPromptRuns).mockResolvedValueOnce([run("running")]).mockResolvedValue([run("empty")]);
  render(<PromptRunsProvider>page</PromptRunsProvider>);
  await waitFor(() => expect(fetchPromptRuns).toHaveBeenCalledTimes(1));
  // The list is delivered, and the poll started, a moment after it was read.
  await act(() => vi.advanceTimersByTimeAsync(10));
  await tick();
  await screen.findByText("Review found no issues.");

  const reads = vi.mocked(fetchPromptRuns).mock.calls.length;
  await tick();
  expect(vi.mocked(fetchPromptRuns).mock.calls.length).toBe(reads);
});

it("does not call a run it just started unknown because an older list lacks it", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(fetchPromptRuns).mockResolvedValueOnce([]).mockResolvedValue([run("done", "new-run")]);
  render(<PromptRunsProvider>page</PromptRunsProvider>);
  await waitFor(() => expect(fetchPromptRuns).toHaveBeenCalledTimes(1));

  fireEvent.click(screen.getByRole("button", { name: "Start run" }));
  await screen.findByText("Running Spelling…");
  expect(screen.queryByText(/no longer known/)).toBeNull();

  await tick();
  await screen.findByText("Review finished; its findings are a comment on the element.");
});
