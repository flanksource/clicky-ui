import { useCallback, useEffect, useRef, useState } from "react";
import { useLatest } from "../../hooks/use-latest";
import { evaluate as evaluateRemote, type EvalRequest, type EvalResponse, type PlaygroundSample } from "./api.ts";
import type { EvalLanguage } from "./languages.ts";
import type { EvaluatorOptions } from "./useEvaluator.ts";

export interface SampleRunsPayload {
  language: EvalLanguage;
  source: string;
  samples: PlaygroundSample[];
}

export interface SampleResult {
  sample: PlaygroundSample;
  request: EvalRequest;
  response: EvalResponse;
}

export interface SampleRuns {
  /** In sample order, growing as each evaluation lands. */
  results: SampleResult[];
  pending: boolean;
  progress: { done: number; total: number } | null;
  /** The source, language or samples changed since the shown results. */
  stale: boolean;
  run: () => Promise<void>;
}

/**
 * Evaluates one expression against every sample, only when asked.
 *
 * Samples run one after another, never in parallel: a host evaluator may call
 * functions with side effects or that hand out generated values, and those
 * must see the samples in the order the author reads them.
 */
export function useSampleRuns(
  apiBase: string,
  payload: SampleRunsPayload,
  options: Pick<EvaluatorOptions, "evaluate"> = {},
): SampleRuns {
  const [results, setResults] = useState<SampleResult[]>([]);
  const [progress, setProgress] = useState<SampleRuns["progress"]>(null);
  const [evaluated, setEvaluated] = useState<string | null>(null);

  const latest = useLatest({ payload, evaluate: options.evaluate });
  const runningRef = useRef(false);
  const abortRef = useRef<AbortController | undefined>(undefined);

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = useCallback(async () => {
    if (runningRef.current) return;
    const { payload: current, evaluate } = latest.current;
    if (!current.source.trim() || current.samples.length === 0) {
      setResults([]);
      setEvaluated(fingerprint(current));
      return;
    }

    runningRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    const requests = current.samples.map((sample) => ({
      sample,
      request: { language: current.language, source: current.source, input: sample.input },
    }));
    const total = requests.length;
    try {
      const evaluateOne = evaluate ?? ((request: EvalRequest, signal: AbortSignal) => evaluateRemote(apiBase, request, signal));

      // The results shown from here on belong to this payload, so they are
      // current while they arrive and go stale only once it is edited.
      const collected: SampleResult[] = [];
      setResults([]);
      setEvaluated(fingerprint(current));
      setProgress({ done: 0, total });
      const runSample = async ({ sample, request }: (typeof requests)[number], index: number) => {
        if (controller.signal.aborted) return;
        let response: EvalResponse;
        try {
          response = await evaluateOne(request, controller.signal);
        } catch (cause) {
          if (controller.signal.aborted) return;
          response = { result: "", durationMs: 0, error: { message: String(cause) } };
        }
        if (controller.signal.aborted) return;
        collected.push({ sample, request, response });
        setResults([...collected]);
        setProgress({ done: index + 1, total });
      };
      await requests.reduce(
        (previous, entry, index) => previous.then(() => runSample(entry, index)),
        Promise.resolve(),
      );
    } finally {
      runningRef.current = false;
      if (!controller.signal.aborted) setProgress(null);
    }
  }, [apiBase, latest]);

  return {
    results,
    pending: progress !== null,
    progress,
    stale: payload.source.trim() !== "" && evaluated !== fingerprint(payload),
    run,
  };
}

function fingerprint({ language, source, samples }: SampleRunsPayload): string {
  return JSON.stringify([language, source, samples.map((sample) => [sample.id, sample.input])]);
}
