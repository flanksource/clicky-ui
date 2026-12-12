import { useCallback, useEffect, useRef, useState } from "react";
import { useLatest } from "../../hooks/use-latest";

/** How long typing settles before an automatic run fires. */
export const DEFAULT_DEBOUNCE_MS = 250;

export interface EvaluationOptions<Payload, Result> {
  /**
   * Runs one evaluation. `signal` aborts when a newer run supersedes this one,
   * the session changes or the component unmounts; honour it, and let an abort
   * reject rather than resolve.
   */
  evaluate: (payload: Payload, signal: AbortSignal) => Promise<Result>;
  /**
   * `automatic` (default) re-runs, debounced, as the payload changes while
   * auto-run is on. `explicit` only runs when `run()` is called.
   */
  mode?: "automatic" | "explicit";
  /** Quiet period before an automatic run. Defaults to 250ms. */
  debounceMs?: number;
  /**
   * A payload with nothing to evaluate. It is not sent: the result clears, and
   * it is never reported stale. Defaults to never empty.
   */
  isEmpty?: (payload: Payload) => boolean;
  /**
   * Results belong to a session: when this value changes (the language, a
   * connection), the previous session's result and any request still in flight
   * are dropped, even if the value later returns. Defaults to one session.
   */
  sessionKey?: (payload: Payload) => unknown;
  /**
   * Two payloads with the same key produce the same result, so a result is stale
   * once its payload's key differs from the current one. Defaults to
   * `JSON.stringify`.
   */
  payloadKey?: (payload: Payload) => string;
  /** localStorage key to persist the auto-run toggle under. Not persisted when omitted. */
  autoRunStorageKey?: string;
}

export interface Evaluation<Payload, Result> {
  /** The latest result, for the current session. */
  result: Result | null;
  /** `evaluate` rejected (other than by abort); `cause` is what it threw. */
  failure: { cause: unknown } | null;
  /** The payload `result` or `failure` was produced for. */
  evaluatedPayload: Payload | null;
  /** A request is in flight. */
  pending: boolean;
  /** The payload has changed since the shown result was produced. */
  stale: boolean;
  autoRun: boolean;
  explicit: boolean;
  setAutoRun: (next: boolean) => void;
  /** Evaluates now, skipping the debounce. */
  run: () => Promise<void>;
}

type Session = { key: unknown };
type Outcome<Payload, Result> = { session: Session; payload: Payload; result: Result | null; failure: { cause: unknown } | null };
type Request = { session: Session; controller: AbortController; explicit: boolean };

/**
 * Debounced, abortable evaluation of a payload of the host's own type, with
 * pending and stale state. `useEvaluator` binds it to the packaged expression
 * request and response; use this directly for any other evaluator.
 *
 * Automatic evaluation is convenient for a short input and a nuisance for a
 * long one -- a debounce fires mid-keystroke and reports errors for half-written
 * input -- so it is a toggle, and an explicit run is always available (also the
 * only way to re-run something whose result changes on its own).
 */
export function useEvaluation<Payload, Result>(payload: Payload, options: EvaluationOptions<Payload, Result>): Evaluation<Payload, Result> {
  const { debounceMs = DEFAULT_DEBOUNCE_MS, autoRunStorageKey } = options;
  const explicit = options.mode === "explicit";
  const payloadKey = (options.payloadKey ?? JSON.stringify)(payload);
  const sessionKey = options.sessionKey?.(payload);

  const [autoRun, setAutoRunState] = useState(() => readAutoRun(autoRunStorageKey));
  const [outcome, setOutcome] = useState<Outcome<Payload, Result> | null>(null);
  const [request, setRequest] = useState<Request | null>(null);
  const [session, setSession] = useState<Session>(() => ({ key: sessionKey }));
  if (!Object.is(session.key, sessionKey)) setSession({ key: sessionKey });

  const activeRequest = useRef<Request | null>(null);
  const latest = useLatest({ payload, session, options });

  useEffect(() => () => {
    const active = activeRequest.current;
    if (active?.session === session) active.controller.abort();
  }, [session]);

  const evaluateNow = useCallback(async () => {
    const { payload: current, session, options: currentOptions } = latest.current;
    const active = activeRequest.current;
    if (explicit && active?.explicit && active.session === session) return;
    active?.controller.abort();
    if (currentOptions.isEmpty?.(current)) {
      activeRequest.current = null;
      setRequest(null);
      setOutcome({ session, payload: current, result: null, failure: null });
      return;
    }

    const controller = new AbortController();
    const next: Request = { session, controller, explicit };
    activeRequest.current = next;
    setRequest(next);
    try {
      const result = await currentOptions.evaluate(current, controller.signal);
      if (!controller.signal.aborted) setOutcome({ session, payload: current, result, failure: null });
    } catch (cause) {
      if (!controller.signal.aborted) setOutcome({ session, payload: current, result: null, failure: { cause } });
    } finally {
      if (activeRequest.current === next) activeRequest.current = null;
      setRequest((currentRequest) => currentRequest === next ? null : currentRequest);
    }
  }, [explicit, latest]);

  useEffect(() => {
    if (explicit || !autoRun) return;
    const timer = setTimeout(() => { void evaluateNow(); }, debounceMs);
    return () => clearTimeout(timer);
  }, [payloadKey, session, autoRun, explicit, debounceMs, evaluateNow]);

  const setAutoRun = useCallback(
    (next: boolean) => {
      setAutoRunState(next);
      if (autoRunStorageKey) window.localStorage.setItem(autoRunStorageKey, String(next));
      if (next && !explicit) void evaluateNow();
    },
    [autoRunStorageKey, evaluateNow, explicit],
  );

  const current = outcome?.session === session ? outcome : null;
  const empty = options.isEmpty?.(payload) ?? false;
  const stale = !empty && (!current || (options.payloadKey ?? JSON.stringify)(current.payload) !== payloadKey);
  return {
    result: current?.result ?? null,
    failure: current?.failure ?? null,
    evaluatedPayload: current?.payload ?? null,
    pending: request?.session === session,
    stale,
    autoRun: explicit ? false : autoRun,
    explicit,
    setAutoRun,
    run: evaluateNow,
  };
}

function readAutoRun(storageKey: string | undefined): boolean {
  if (typeof window === "undefined" || !storageKey) return true;
  // Default on: the playground should evaluate as soon as it opens.
  return window.localStorage.getItem(storageKey) !== "false";
}
