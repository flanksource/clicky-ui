/**
 * The playground UI over the language support in the root entry.
 *
 * A separate entry because it pulls in React components and Monaco's editor,
 * while a host that only wants highlighting and completion in its own editor
 * needs none of that.
 */
export { ExpressionPlayground } from "./playground/ExpressionPlayground.tsx";
export type {
  ExpressionPlaygroundProps,
  PlaygroundContext,
  PlaygroundResultContext,
  PlaygroundState,
  PlaygroundTab,
} from "./playground/ExpressionPlayground.tsx";

export { JSONPathPlayground } from "./playground/JSONPathPlayground.tsx";

export { LANGUAGES, SECTIONS, languageById } from "./playground/languages.ts";
export type {
  BuiltinEvalLanguage,
  EvalLanguage,
  PlaygroundLanguage,
} from "./playground/languages.ts";

export {
  DEFAULT_API_BASE,
  evaluate,
  fetchExamples,
  fetchSpec,
} from "./playground/api.ts";
export type {
  EvalError,
  EvalRequest,
  EvalResponse,
  Example,
  FormatPath,
  PlaygroundSample,
  ResultExpectation,
} from "./playground/api.ts";

export { DEFAULT_DEBOUNCE_MS, useEvaluation } from "./playground/useEvaluation.ts";
export type { Evaluation, EvaluationOptions } from "./playground/useEvaluation.ts";
export { useEvaluator } from "./playground/useEvaluator.ts";
export type { Evaluator, EvaluatorOptions, EvaluatorPayload } from "./playground/useEvaluator.ts";
export { useSampleRuns } from "./playground/useSampleRuns.ts";
export type { SampleResult, SampleRuns, SampleRunsPayload } from "./playground/useSampleRuns.ts";
export { classifySample, nextFailure, tallySamples } from "./playground/sampleOutcome.ts";
export type { SampleOutcome } from "./playground/sampleOutcome.ts";
export { useParsedInput } from "./playground/useParsedInput.ts";
export type { ParsedInput } from "./playground/useParsedInput.ts";
