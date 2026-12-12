import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEvaluation, type EvaluationOptions } from "./useEvaluation.ts";

// A host payload and result that are not the packaged EvalRequest/EvalResponse.
type Query = { text: string; limit: number };
type Rows = { rows: string[] };

const query: Query = { text: "level = error", limit: 10 };

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

const defaults = (evaluate: EvaluationOptions<Query, Rows>["evaluate"], extra: Partial<EvaluationOptions<Query, Rows>> = {}): EvaluationOptions<Query, Rows> =>
  ({ evaluate, ...extra });

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useEvaluation", () => {
  it("evaluates a payload and result of the host's own types", async () => {
    const evaluate = vi.fn(async (payload: Query): Promise<Rows> => ({ rows: [payload.text] }));
    const { result } = renderHook(() => useEvaluation(query, defaults(evaluate, { mode: "explicit" })));

    await act(async () => { await result.current.run(); });

    expect([result.current.result, result.current.evaluatedPayload, result.current.failure]).toEqual([{ rows: [query.text] }, query, null]);
    expect(evaluate).toHaveBeenCalledWith(query, expect.any(AbortSignal));
  });

  it("debounces typing: only the last payload is evaluated, after the quiet period", async () => {
    const evaluate = vi.fn(async (payload: Query): Promise<Rows> => ({ rows: [payload.text] }));
    const { rerender } = renderHook(({ payload }) => useEvaluation(payload, defaults(evaluate, { debounceMs: 400 })), { initialProps: { payload: query } });

    rerender({ payload: { ...query, text: "level = e" } });
    await act(async () => { vi.advanceTimersByTime(300); });
    rerender({ payload: { ...query, text: "level = err" } });
    await act(async () => { vi.advanceTimersByTime(399); });
    expect(evaluate).not.toHaveBeenCalled();

    await act(async () => { vi.advanceTimersByTime(1); });

    expect(evaluate.mock.calls.map(([payload]) => payload.text)).toEqual(["level = err"]);
  });

  it("never evaluates on its own in explicit mode", async () => {
    const evaluate = vi.fn(async (): Promise<Rows> => ({ rows: [] }));
    const { result } = renderHook(() => useEvaluation(query, defaults(evaluate, { mode: "explicit" })));

    await act(async () => { vi.advanceTimersByTime(10_000); });

    expect([evaluate.mock.calls.length, result.current.autoRun, result.current.explicit]).toEqual([0, false, true]);
  });

  it("aborts the request a newer run supersedes and discards its late result", async () => {
    const first = deferred<Rows>();
    const second = deferred<Rows>();
    const signals: AbortSignal[] = [];
    const evaluate = vi.fn((_payload: Query, signal: AbortSignal) => {
      signals.push(signal);
      return signals.length === 1 ? first.promise : second.promise;
    });
    const { result, rerender } = renderHook(({ payload }) => useEvaluation(payload, defaults(evaluate)), { initialProps: { payload: query } });

    await act(async () => { vi.advanceTimersByTime(250); });
    rerender({ payload: { ...query, text: "level = warn" } });
    await act(async () => { vi.advanceTimersByTime(250); });
    expect(signals.map((signal) => signal.aborted)).toEqual([true, false]);

    await act(async () => { second.resolve({ rows: ["warn"] }); });
    await act(async () => { first.resolve({ rows: ["stale"] }); });

    expect(result.current.result).toEqual({ rows: ["warn"] });
  });

  it("reports pending while a request is in flight and clears it when it lands", async () => {
    const pending = deferred<Rows>();
    const { result } = renderHook(() => useEvaluation(query, defaults(() => pending.promise, { mode: "explicit" })));

    await act(async () => { void result.current.run(); });
    expect(result.current.pending).toBe(true);

    await act(async () => { pending.resolve({ rows: [] }); });
    expect(result.current.pending).toBe(false);
  });

  it("marks the shown result stale once the payload no longer matches what produced it", async () => {
    const evaluate = vi.fn(async (): Promise<Rows> => ({ rows: ["a"] }));
    const { result, rerender } = renderHook(({ payload }) => useEvaluation(payload, defaults(evaluate, { mode: "explicit" })), { initialProps: { payload: query } });
    expect(result.current.stale).toBe(true);

    await act(async () => { await result.current.run(); });
    expect(result.current.stale).toBe(false);

    rerender({ payload: { ...query, limit: 20 } });

    expect([result.current.stale, result.current.result]).toEqual([true, { rows: ["a"] }]);
  });

  it("compares payloads by the host's payloadKey, so irrelevant fields do not make a result stale", async () => {
    const evaluate = vi.fn(async (): Promise<Rows> => ({ rows: [] }));
    const options = defaults(evaluate, { mode: "explicit", payloadKey: (payload) => payload.text });
    const { result, rerender } = renderHook(({ payload }) => useEvaluation(payload, options), { initialProps: { payload: query } });
    await act(async () => { await result.current.run(); });

    rerender({ payload: { ...query, limit: 99 } });

    expect(result.current.stale).toBe(false);
  });

  it("surfaces a thrown error as `failure` with its cause, not as a result", async () => {
    const cause = new Error("backend down");
    const { result } = renderHook(() => useEvaluation(query, defaults(async () => { throw cause; }, { mode: "explicit" })));

    await act(async () => { await result.current.run(); });

    expect([result.current.result, result.current.failure]).toEqual([null, { cause }]);
  });

  it("does not report the rejection of a superseded request as a failure", async () => {
    const first = deferred<Rows>();
    const second = deferred<Rows>();
    let calls = 0;
    const { result, rerender } = renderHook(
      ({ payload }) => useEvaluation(payload, defaults(() => (++calls === 1 ? first.promise : second.promise))),
      { initialProps: { payload: query } },
    );
    await act(async () => { vi.advanceTimersByTime(250); });
    rerender({ payload: { ...query, text: "level = warn" } });
    await act(async () => { vi.advanceTimersByTime(250); });

    await act(async () => { first.reject(new DOMException("aborted", "AbortError")); });

    expect([result.current.failure, result.current.pending]).toEqual([null, true]);
  });

  it("makes no request for a payload the host calls empty, and does not call it stale", async () => {
    const evaluate = vi.fn(async (): Promise<Rows> => ({ rows: [] }));
    const empty: Query = { text: "  ", limit: 1 };
    const { result } = renderHook(() => useEvaluation(empty, defaults(evaluate, { mode: "explicit", isEmpty: (payload) => !payload.text.trim() })));

    await act(async () => { await result.current.run(); });

    expect([evaluate.mock.calls.length, result.current.result, result.current.stale]).toEqual([0, null, false]);
  });

  it("drops a late result when the session changes away and back", async () => {
    const late = deferred<Rows>();
    const { result, rerender } = renderHook(
      ({ payload }) => useEvaluation(payload, defaults(() => late.promise, { mode: "explicit", sessionKey: (value) => value.limit })),
      { initialProps: { payload: query } },
    );
    await act(async () => { void result.current.run(); });

    rerender({ payload: { ...query, limit: 20 } });
    rerender({ payload: query });
    await act(async () => { late.resolve({ rows: ["late"] }); });

    expect([result.current.result, result.current.pending, result.current.stale]).toEqual([null, false, true]);
  });

  it("persists the auto-run toggle under the host's storage key and restores it", () => {
    const evaluate = vi.fn(async (): Promise<Rows> => ({ rows: [] }));
    const options = defaults(evaluate, { autoRunStorageKey: "host:auto-run" });
    const first = renderHook(() => useEvaluation(query, options));
    expect(first.result.current.autoRun).toBe(true);

    act(() => first.result.current.setAutoRun(false));
    first.unmount();
    const second = renderHook(() => useEvaluation(query, options));

    expect([window.localStorage.getItem("host:auto-run"), second.result.current.autoRun]).toEqual(["false", false]);
  });

  it("does not touch storage when the host gives no key", () => {
    const { result } = renderHook(() => useEvaluation(query, defaults(async () => ({ rows: [] }))));

    act(() => result.current.setAutoRun(false));

    expect([window.localStorage.length, result.current.autoRun]).toEqual([0, false]);
  });
});
