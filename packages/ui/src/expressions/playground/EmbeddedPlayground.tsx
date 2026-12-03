import { useMemo, useState } from "react";
import { spec } from "../lang/index.ts";
import type { GomplateSpec } from "../lang/index.ts";
import type { EvalRequest, EvalResponse, Example, FormatPath, PlaygroundSample, ResultExpectation } from "./api.ts";
import { ExpressionPlayground } from "./ExpressionPlayground.tsx";
import { languageById } from "./languages.ts";

const NO_EXAMPLES: Example[] = [];

export interface EmbeddedPlaygroundProps {
  /** The one language this embedding writes; there is no switcher. */
  language: "cel" | "jsonpath";
  /** The expression the editor opens with. */
  source: string;
  /** The document the input pane opens with. */
  input: string;
  /** Called with the expression as it is edited, for the host's Apply. */
  onSourceChange: (source: string) => void;
  /** The host's evaluator: the engine that runs the expression for real. */
  evaluate: (request: EvalRequest) => Promise<EvalResponse>;
  samples: PlaygroundSample[];
  /** "Load an example" entries; none by default. */
  examples?: Example[];
  expectation?: ResultExpectation | undefined;
  formatPath: FormatPath;
  /** Explicit leaves evaluation to the Run button. */
  executionMode?: "automatic" | "explicit";
  /**
   * The host's catalogue (a gomplate catalog.Build spec). Omitted, the packaged
   * one is used; a `complete` spec replaces it.
   */
  spec?: GomplateSpec | undefined;
  /** The host's reference page per catalogue, shown in place of the Functions table. */
  reference?: Partial<Record<"cel" | "gotemplate", string>> | undefined;
}

/**
 * The full expression playground, for a host that evaluates on its own engine.
 *
 * It owns the three things the playground would otherwise fetch from a gomplate
 * server: the evaluator (the host's), the catalogue (the host's, else the
 * packaged one) and the examples (the host's, or none). So nothing here makes a
 * request to an endpoint the host does not serve.
 */
export function EmbeddedPlayground({
  language,
  source,
  input,
  onSourceChange,
  evaluate,
  samples,
  examples = NO_EXAMPLES,
  expectation,
  formatPath,
  executionMode,
  spec: hostSpec,
  reference,
}: EmbeddedPlaygroundProps) {
  const languages = useMemo(() => [languageById(language)], [language]);
  // The starting state only: the playground owns the text from here on, and
  // reports edits through `onSourceChange`.
  const [initial] = useState(() => ({ language, source, input }));

  return (
    <ExpressionPlayground
      className="h-full"
      languages={languages}
      spec={hostSpec ?? spec}
      examples={examples}
      {...(reference ? { reference } : {})}
      evaluate={evaluate}
      samples={samples}
      formatPath={formatPath}
      pathInsertion={language === "jsonpath" ? "replace" : "caret"}
      defaultValue={initial}
      onChange={(state) => onSourceChange(state.source)}
      {...(expectation ? { expectation } : {})}
      {...(executionMode ? { executionMode } : {})}
    />
  );
}
