import { useState } from "react";
import type { ExpressionPlaygroundProps } from "./ExpressionPlayground";
import type { PlaygroundSample } from "./api";
import type { PlaygroundLanguage } from "./languages";
import type { ResultViewId } from "./panels/ResultView";
import { useEvaluator, type Evaluator } from "./useEvaluator";
import { useSampleRuns } from "./useSampleRuns";

export function usePlaygroundRunner({
  apiBase, language, source, input, samples, outputTab, evaluate, executionMode,
}: {
  apiBase: string;
  language: PlaygroundLanguage;
  source: string;
  input: string;
  samples: PlaygroundSample[];
  outputTab: string;
  evaluate: ExpressionPlaygroundProps["evaluate"];
  executionMode: ExpressionPlaygroundProps["executionMode"];
}) {
  const evaluateWith = language.evaluate ?? evaluate;
  const evaluatorOptions = evaluateWith ? { evaluate: evaluateWith } : undefined;
  const evaluator = useEvaluator(apiBase, { language: language.evalLanguage, source, input }, {
    ...evaluatorOptions,
    ...(executionMode ? { mode: executionMode } : {}),
  });
  const sampleRuns = useSampleRuns(apiBase, { language: language.evalLanguage, source, samples }, evaluatorOptions);
  const [resultView, setResultView] = useState<ResultViewId>("input");

  // The Run button and editor shortcuts both target the visible result view.
  const showingSamples = samples.length > 1 && outputTab === "result" && resultView === "samples";
  const runner: Evaluator = showingSamples
    ? {
        ...evaluator,
        explicit: true,
        autoRun: false,
        run: sampleRuns.run,
        pending: sampleRuns.pending,
        stale: sampleRuns.stale,
      }
    : evaluator;
  return { evaluator, sampleRuns, runner, resultView, setResultView, showingSamples };
}
