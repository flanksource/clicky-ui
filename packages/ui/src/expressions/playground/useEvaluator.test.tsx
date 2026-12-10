import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useEvaluator } from "./useEvaluator.ts";
import type { EvalRequest, EvalResponse } from "./api.ts";
import { ResultView } from "./panels/ResultView.tsx";

const request: EvalRequest = { language: "gotemplate", source: "{{custom.next}}", input: "source: one" };
const answer: EvalResponse = { result: "issued-1", durationMs: 1 };

describe("useEvaluator explicit execution", () => {
  it("copies the expression and sample that failed after the editor draft changes", async () => {
    const message = "Expected one stored field type";
    const evaluate = vi.fn(async () => ({ result: "", durationMs: 1, error: { message } }));
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    try {
      function Evaluation({ draft }: { draft: EvalRequest }) {
        const evaluator = useEvaluator("/unused", draft, { mode: "explicit", evaluate });
        return <>
          <button type="button" onClick={() => void evaluator.run()}>Evaluate</button>
          <ResultView view="input" onViewChange={vi.fn()} evaluator={evaluator} samples={[]} onUseInput={vi.fn()}
            sampleRuns={{ results: [], pending: false, progress: null, stale: false, run: vi.fn() }} />
        </>;
      }
      const { rerender } = render(<Evaluation draft={request} />);
      fireEvent.click(screen.getByRole("button", { name: "Evaluate" }));
      await screen.findByText(message);
      rerender(<Evaluation draft={{ ...request, source: "{{custom.revised}}", input: "source: revised" }} />);
      fireEvent.click(screen.getByRole("button", { name: "Copy error details" }));
      await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringContaining(
        `Expression:\n${request.source}\n\nSample input:\n${request.input}`,
      )));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not evaluate on mount or edits and guards every overlapping run", async () => {
    let finish: ((value: EvalResponse) => void) | undefined;
    const evaluate = vi.fn(() => new Promise<EvalResponse>((resolve) => { finish = resolve; }));
    const { result, rerender } = renderHook(
      ({ source }) => useEvaluator("/unused", { ...request, source }, { mode: "explicit", evaluate }),
      { initialProps: { source: request.source } },
    );
    rerender({ source: "{{custom.next}}-changed" });
    expect(evaluate).not.toHaveBeenCalled();
    await act(async () => { void result.current.run(); });
    await waitFor(() => expect(evaluate).toHaveBeenCalledTimes(1));
    await act(async () => { void result.current.run(); });
    expect(evaluate).toHaveBeenCalledTimes(1);
    expect(evaluate).toHaveBeenCalledWith({ ...request, source: "{{custom.next}}-changed" }, expect.any(AbortSignal));
    await act(async () => { finish?.(answer); });
    await waitFor(() => expect(result.current.response).toEqual(answer));
    expect(result.current.autoRun).toBe(false);
  });

  it("evaluates on the first Run and reports transport failures", async () => {
    const evaluate = vi.fn(async () => { throw new Error("server unavailable"); });
    const { result } = renderHook(() => useEvaluator("/unused", request, { mode: "explicit", evaluate }));
    await act(async () => { await result.current.run(); });
    expect(result.current.response?.error?.message).toContain("server unavailable");
  });

  it("discards a late response after switching away and back to that language", async () => {
    let finish: ((value: EvalResponse) => void) | undefined;
    const evaluate = vi.fn(() => new Promise<EvalResponse>((resolve) => { finish = resolve; }));
    const { result, rerender } = renderHook(
      (payload: EvalRequest) => useEvaluator("/unused", payload, { mode: "explicit", evaluate }),
      { initialProps: request },
    );
    await act(async () => { void result.current.run(); });

    rerender({ ...request, language: "cel" });
    rerender(request);
    await act(async () => { finish?.(answer); });

    expect({ response: result.current.response, pending: result.current.pending, stale: result.current.stale })
      .toEqual({ response: null, pending: false, stale: true });
  });
});
