import { useCallback, useEffect, useRef, useState } from "react";
import { useLatest } from "../../hooks/use-latest";
import { evaluate, type EvalRequest, type EvalResponse } from "./api.ts";

const AUTO_RUN_STORAGE_KEY = "expressions:auto-run";

/** How long typing settles before an automatic run fires. */
const DEBOUNCE_MS = 250;

export interface Evaluator {
  response: EvalResponse | null;
  evaluatedRequest: Payload | null;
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

type Payload = Pick<EvalRequest, "language" | "source" | "input">;

type LanguageSession = { language: Payload["language"] };
type Evaluation = { session: LanguageSession; payload: Payload; response: EvalResponse | null };
type EvaluationRequest = { session: LanguageSession; controller: AbortController; explicit: boolean };

export interface EvaluatorOptions {
  mode?: "automatic" | "explicit";
  evaluate?: (request: EvalRequest, signal: AbortSignal) => Promise<EvalResponse>;
}

/**
 * Runs an expression against the Go evaluator.
 *
 * Automatic evaluation is convenient for a one-line expression and a nuisance
 * for anything longer: a debounce fires mid-keystroke and reports errors for
 * half-written input. So it is a toggle, and an explicit run is always
 * available -- which is also the only way to re-run an expression whose value
 * changes on its own (`time.Now()`, `uuid.V4()`, `random.*`).
 */
export function useEvaluator(apiBase: string, payload: Payload, options: EvaluatorOptions = {}): Evaluator {
  const explicit = options.mode === "explicit";
  const [autoRun, setAutoRunState] = useState(readAutoRun);
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null);
  const [request, setRequest] = useState<EvaluationRequest | null>(null);
  const [session, setSession] = useState<LanguageSession>(() => ({ language: payload.language }));
  if (session.language !== payload.language) setSession({ language: payload.language });

  const activeRequest = useRef<EvaluationRequest | null>(null);
  const latest = useLatest({ payload, session, evaluate: options.evaluate });

  useEffect(() => () => {
    const active = activeRequest.current;
    if (active?.session === session) active.controller.abort();
  }, [session]);

  const evaluateNow = useCallback(async () => {
    const { payload: current, session, evaluate: evaluateLocally } = latest.current;
    const active = activeRequest.current;
    if (explicit && active?.explicit && active.session === session) return;
    active?.controller.abort();
    if (!current.source.trim()) {
      activeRequest.current = null;
      setRequest(null);
      setEvaluation({ session, payload: current, response: null });
      return;
    }

    const controller = new AbortController();
    const next = { session, controller, explicit };
    activeRequest.current = next;
    setRequest(next);
    try {
      const response = await (evaluateLocally ?? ((request, signal) => evaluate(apiBase, request, signal)))(current, controller.signal);
      if (!controller.signal.aborted) {
        setEvaluation({ session, payload: current, response });
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setEvaluation({ session, payload: current, response: { result: "", durationMs: 0, error: { message: String(cause) } } });
      }
    } finally {
      if (activeRequest.current === next) activeRequest.current = null;
      setRequest((current) => current === next ? null : current);
    }
  }, [apiBase, explicit, latest]);

  useEffect(() => {
    if (explicit || !autoRun) return;
    const timer = setTimeout(() => { void evaluateNow(); }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [payload.language, payload.source, payload.input, autoRun, explicit, evaluateNow]);

  const setAutoRun = useCallback(
    (next: boolean) => {
      setAutoRunState(next);
      window.localStorage.setItem(AUTO_RUN_STORAGE_KEY, String(next));
      if (next && !explicit) void evaluateNow();
    },
    [evaluateNow, explicit],
  );

  const current = evaluation?.session === session ? evaluation : null;
  return {
    response: current?.response ?? null,
    evaluatedRequest: current?.payload ?? null,
    pending: request?.session === session,
    stale: isStale(current?.payload ?? null, payload),
    autoRun: explicit ? false : autoRun,
    explicit,
    setAutoRun,
    run: evaluateNow,
  };
}

function isStale(evaluated: Payload | null, current: Payload): boolean {
  if (!current.source.trim()) return false;
  if (!evaluated) return true;
  return (
    evaluated.source !== current.source ||
    evaluated.input !== current.input ||
    evaluated.language !== current.language
  );
}

function readAutoRun(): boolean {
  if (typeof window === "undefined") return true;
  // Default on: the playground should evaluate as soon as it opens.
  return window.localStorage.getItem(AUTO_RUN_STORAGE_KEY) !== "false";
}
