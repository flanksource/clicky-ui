import { useCallback, useEffect, useRef, useState } from "react";

// How often what is read behind the head is shown.
const HISTORY_PUBLISH_MS = 1000;

export type Sink<T> = {
  signal: AbortSignal;
  /** Shows `value`; `loadingHistory` omitted keeps what was last said. */
  publish: (value: T, loadingHistory?: boolean) => void;
  /** Says why reading the new records failed, or that it no longer does. */
  report: (error: string | undefined) => void;
  /** Says why something stopped that nothing restarts by itself; it stays until a retry. */
  fail: (error: string) => void;
};

/** What is behind the head of a source, taken a step at a time. */
export type History = { pending: () => boolean; step: (signal: AbortSignal) => Promise<void> };

export type Source<T> = {
  key: string;
  /** Reads what is new. */
  head: (signal: AbortSignal) => Promise<void>;
  value: () => T;
  history?: History;
  /** Follows a running capture over server-sent events; absent when it must be polled. */
  stream?: (sink: Sink<T>) => () => void;
};

export type Cadence = { done: boolean; follow: "stream" | "poll"; intervalMs: number };

export const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Takes a source's history, showing it about once a second. A failure stops it for this follow. */
export function historyDrain<T>(source: Pick<Source<T>, "value" | "history">, sink: Sink<T>) {
  const { history, value } = source;
  let failed = false;
  let running = false;
  let shownAt = 0;
  const loading = () => !failed && !!history?.pending();
  const show = () => {
    shownAt = Date.now();
    sink.publish(value(), loading());
  };
  return {
    loading,
    show,
    /** Steps until nothing is left or `until` has passed, at least once. */
    async run(until: number) {
      if (running || !loading()) return;
      running = true;
      do {
        try {
          await history!.step(sink.signal);
        } catch (e: unknown) {
          failed = true;
          show();
          sink.fail(message(e));
          break;
        }
        if (!loading() || Date.now() - shownAt >= HISTORY_PUBLISH_MS) show();
      } while (!sink.signal.aborted && loading() && Date.now() < until);
      running = false;
    },
  };
}

/** Reads source, then its history, and keeps reading what is new while the capture runs. */
function followSource<T>(source: Source<T>, sink: Sink<T>, { done, follow, intervalMs }: Cadence): () => void {
  if (!done && follow === "stream" && source.stream) return source.stream(sink);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const history = historyDrain(source, sink);
  // New records come before older ones whenever both are due.
  const cycle = async () => {
    let next = Infinity;
    try {
      await source.head(sink.signal);
      sink.report(undefined);
      history.show();
      if (!done) next = Date.now() + intervalMs;
      await history.run(next);
    } catch (e: unknown) {
      sink.report(message(e));
    }
    if (done || sink.signal.aborted) return;
    timer = setTimeout(() => void cycle(), next === Infinity ? intervalMs : Math.max(0, next - Date.now()));
  };
  void cycle();
  return () => clearTimeout(timer);
}

type State<T> = { key: string; value?: T; loadingHistory?: boolean; error?: string | undefined; stopError?: string | undefined };

/** The state of one source, with the sink that writes it while its signal holds. */
function useTraceState<T>() {
  const [state, setState] = useState<State<T>>({ key: "" });
  const change = useCallback((key: string, next: Partial<State<T>>) => {
    setState((current) => ({ ...(current.key === key ? current : {}), ...next, key }));
  }, []);
  const sinkFor = useCallback((key: string, signal: AbortSignal): Sink<T> => {
    const write = (next: Partial<State<T>>) => {
      if (!signal.aborted) change(key, next);
    };
    return {
      signal,
      publish: (value, loadingHistory) => write({ value, ...(loadingHistory !== undefined ? { loadingHistory } : {}) }),
      report: (error) => write({ error }),
      fail: (stopError) => write({ stopError }),
    };
  }, [change]);
  return { state, change, sinkFor };
}

/** The latest value of a source, the last good one kept through failures; a change of `key` starts empty. */
export function useTraceRead<T>(source: Source<T> | undefined, { done, follow, intervalMs }: Cadence) {
  const { state, change, sinkFor } = useTraceState<T>();
  const [attempt, setAttempt] = useState(0);

  // The running follow, so a reload of a source left behind never publishes.
  const followed = useRef<{ source: Source<T>; signal: AbortSignal } | undefined>(undefined);
  useEffect(() => {
    if (!source) return;
    const abort = new AbortController();
    followed.current = { source, signal: abort.signal };
    // A new follow starts again what had stopped, so that failure no longer holds.
    change(source.key, { stopError: undefined });
    const stop = followSource(source, sinkFor(source.key, abort.signal), { done, follow, intervalMs });
    return () => {
      abort.abort();
      stop();
    };
  }, [source, change, sinkFor, done, follow, intervalMs, attempt]);

  const reload = useCallback(async () => {
    const running = followed.current;
    if (!source || running?.source !== source || running.signal.aborted) return;
    const sink = sinkFor(source.key, running.signal);
    await source.head(running.signal).then(() => sink.publish(source.value()), (e: unknown) => sink.report(message(e)));
  }, [source, sinkFor]);

  const retry = useCallback(() => {
    if (source) change(source.key, { error: undefined, stopError: undefined });
    setAttempt((previous) => previous + 1);
  }, [source, change]);

  const current = source && state.key === source.key ? state : undefined;
  // A running capture's failed read is tried again anyway; a finished one's, and what stopped, are not.
  const stuck = !!current?.stopError || (done && !!current?.error);
  return {
    value: current?.value,
    loadingHistory: current?.loadingHistory ?? false,
    error: current?.stopError ?? current?.error,
    retry: stuck ? retry : undefined,
    reload,
  };
}
