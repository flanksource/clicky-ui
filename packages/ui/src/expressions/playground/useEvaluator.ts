import { evaluate, type EvalRequest, type EvalResponse } from "./api.ts";
import { evalFailure } from "./hostEvaluation.ts";
import { useEvaluation } from "./useEvaluation.ts";

export type EvaluatorPayload = Pick<EvalRequest, "language" | "source" | "input">;

export interface Evaluator {
  response: EvalResponse | null;
  evaluatedRequest: EvaluatorPayload | null;
  /** A request is in flight or a debounce is pending. */
  pending: boolean;
  /** The source or input has changed since the shown result was produced. */
  stale: boolean;
  autoRun: boolean;
  explicit: boolean;
  setAutoRun: (next: boolean) => void;
  /** Evaluates now, skipping the debounce. */
  run: () => Promise<void>;
}

export interface EvaluatorOptions {
  mode?: "automatic" | "explicit";
  evaluate?: (request: EvalRequest, signal: AbortSignal) => Promise<EvalResponse>;
  /** Quiet period before an automatic run. Defaults to 250ms. */
  debounceMs?: number;
}

const AUTO_RUN_STORAGE_KEY = "expressions:auto-run";

const isEmpty = (payload: EvaluatorPayload) => !payload.source.trim();
const sessionKey = (payload: EvaluatorPayload) => payload.language;
const payloadKey = ({ language, source, input }: EvaluatorPayload) => JSON.stringify([language, source, input]);

/**
 * Runs an expression against the Go evaluator, or the host's `evaluate`.
 *
 * `useEvaluation` bound to the packaged request and response: an empty
 * expression is not sent, results belong to the language they were run in, and
 * a thrown error becomes an error response the Result tab can show. For a
 * payload or result of another shape, call `useEvaluation` directly.
 */
export function useEvaluator(apiBase: string, payload: EvaluatorPayload, options: EvaluatorOptions = {}): Evaluator {
  const evaluation = useEvaluation<EvaluatorPayload, EvalResponse>(payload, {
    evaluate: options.evaluate ?? ((request, signal) => evaluate(apiBase, request, signal)),
    isEmpty,
    sessionKey,
    payloadKey,
    autoRunStorageKey: AUTO_RUN_STORAGE_KEY,
    ...(options.mode ? { mode: options.mode } : {}),
    ...(options.debounceMs !== undefined ? { debounceMs: options.debounceMs } : {}),
  });
  const { result, failure } = evaluation;

  return {
    response: result ?? (failure ? evalFailure(String(failure.cause)) : null),
    evaluatedRequest: evaluation.evaluatedPayload,
    pending: evaluation.pending,
    stale: evaluation.stale,
    autoRun: evaluation.autoRun,
    explicit: evaluation.explicit,
    setAutoRun: evaluation.setAutoRun,
    run: evaluation.run,
  };
}
