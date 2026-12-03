import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from "react";
import { Combobox } from "../../components/Combobox";
import { useLatest } from "../../hooks/use-latest";
import { Tabs } from "../../layout/Tabs";
import { MonacoEditor } from "../../monaco/MonacoEditor";
import type { Monaco } from "@monaco-editor/react";
import * as monacoEditor from "monaco-editor";

import {
  mergeSpec,
  registerGomplateLanguages,
  spec as packagedSpec,
} from "../lang/index.ts";
import type { GomplateSpec, RegisteredLanguages } from "../lang/index.ts";
import { DEFAULT_API_BASE, fetchExamples, fetchSpec } from "./api.ts";
import type { EvalRequest, EvalResponse, Example, FormatPath, PlaygroundSample, ResultExpectation } from "./api.ts";
import { LANGUAGES, languageById } from "./languages.ts";
import type { PlaygroundLanguage } from "./languages.ts";
import { GraphPanel } from "./panels/GraphPanel.tsx";
import { ResultView, type ResultViewId } from "./panels/ResultView.tsx";
import { ReferencePanel } from "./panels/ReferencePanel.tsx";
import { SpecPanel } from "./panels/SpecPanel.tsx";
import { TokensPanel } from "./panels/TokensPanel.tsx";
import { RunControls } from "./RunControls.tsx";
import { SampleNavigator } from "./SampleNavigator.tsx";
import { registerRunAction } from "./runAction.ts";
import { useEditorTheme } from "./useEditorTheme.ts";
import { useEvaluator, type Evaluator } from "./useEvaluator.ts";
import { useParsedInput } from "./useParsedInput.ts";
import { useSampleRuns } from "./useSampleRuns.ts";
import { VerticalSplit } from "./VerticalSplit.tsx";
import { rowsToPaneHeight } from "./verticalSplitModel";

/** What the author is editing. Hosts persist this wherever suits them. */
export interface PlaygroundState {
  language: string;
  source: string;
  input: string;
}

export interface ExpressionPlaygroundProps {
  /**
   * Where the host mounted the playground API. Defaults to `/api`; a host
   * serving it behind a prefix passes that instead.
   */
  apiBase?: string;
  /** Languages offered. Defaults to everything gomplate evaluates. */
  languages?: PlaygroundLanguage[];
  /**
   * Samples to offer. Fetched from the server when omitted, so a host that
   * configured `Options.Examples` needs no prop at all.
   */
  examples?: Example[];
  /** Host catalogue. When supplied, the playground does not fetch /spec. */
  spec?: GomplateSpec;
  /**
   * The host's reference page per catalogue. A language with one shows it as
   * its Reference tab instead of the Functions table; the page is embedded with
   * `?embed&theme=<light|dark>` so it can drop its own navigation.
   */
  reference?: Partial<Record<"cel" | "gotemplate", string>>;
  /** Host evaluator for runtimes beyond the packaged playground API. */
  evaluate?: (request: EvalRequest, signal: AbortSignal) => Promise<EvalResponse>;
  /**
   * Inputs the expression should hold for. With two or more, the Result tab
   * offers "All samples", which evaluates the expression against each in turn.
   */
  samples?: PlaygroundSample[];
  /** What the result is going into: allowed values, rules and a validator. */
  expectation?: ResultExpectation;
  /** Explicit mode disables evaluation on mount and edits. */
  executionMode?: "automatic" | "explicit";
  /** Host syntax for paths inserted from the object graph. */
  formatPath?: FormatPath;
  /**
   * Where a path picked in the object graph lands. `caret` (the default) writes
   * it at the cursor, which completes an expression half-written around it;
   * `replace` overwrites the whole expression, for a language whose expression
   * is a path — a JSONPath picked over `$.old` should be `$.new`, not both.
   */
  pathInsertion?: "caret" | "replace";
  /** Controlled state. Pair with `onChange`. */
  value?: PlaygroundState;
  onChange?: (state: PlaygroundState) => void;
  /** Starting state when uncontrolled. */
  defaultValue?: PlaygroundState;
  className?: string;
}

const SOURCE_MODEL_PATH = "inmemory://expressions/source";
const INPUT_MODEL_PATH = "inmemory://expressions/input.yaml";

const EMPTY_STATE: PlaygroundState = { language: "cel", source: "", input: "" };
const NO_SAMPLES: PlaygroundSample[] = [];
const NO_EXAMPLES: Example[] = [];

/**
 * An editor for one expression, the document it runs against, and its result.
 *
 * Deliberately shell-less: it renders the editors and the output panels and
 * nothing around them, so a host frames it with its own navigation. gomplate's
 * playground wraps it in an AppShell with a language rail; an app embedding it
 * in a drawer wraps it in nothing at all.
 *
 * Highlighting, completion and hover come from the catalogue the *server*
 * reports, so a host's own functions are first-class here without this
 * component knowing anything about them.
 */
export function ExpressionPlayground({
  apiBase = DEFAULT_API_BASE,
  languages: offered = LANGUAGES,
  examples,
  spec,
  reference,
  evaluate,
  samples = NO_SAMPLES,
  expectation,
  executionMode,
  formatPath,
  pathInsertion = "caret",
  value,
  onChange,
  defaultValue,
  className,
}: ExpressionPlaygroundProps) {
  const { state, update } = usePlaygroundState({ value, onChange, defaultValue, offered });
  const language = useMemo(
    () => languageById(state.language, offered),
    [state.language, offered],
  );
  const [selectedTab, setOutputTab] = useState("result");
  const outputTab = selectedTab === "spec" && !language.catalogue ? "result" : selectedTab;
  if (outputTab !== selectedTab) setOutputTab(outputTab);

  const evaluator = useEvaluator(apiBase, {
    language: language.evalLanguage,
    source: state.source,
    input: state.input,
  }, {
    ...(executionMode ? { mode: executionMode } : {}),
    ...(evaluate ? { evaluate } : {}),
  });

  const [resultView, setResultView] = useState<ResultViewId>("input");
  const sampleRuns = useSampleRuns(
    apiBase,
    { language: language.evalLanguage, source: state.source, samples },
    evaluate ? { evaluate } : undefined,
  );
  // Run, its shortcut and the Monaco action all drive whichever result view is
  // showing, so "run" never means evaluating something the author cannot see.
  const showingSamples = samples.length > 1 && outputTab === "result" && resultView === "samples";
  const runner: Evaluator = showingSamples
    ? { ...evaluator, explicit: true, autoRun: false, run: sampleRuns.run, pending: sampleRuns.pending, stale: sampleRuns.stale }
    : evaluator;

  const parsedInput = useParsedInput(state.input);
  const { activeSpec, registerLanguages } = usePlaygroundCatalogue({ apiBase, spec, environment: parsedInput.value });
  const forLanguage = usePlaygroundExamples(apiBase, examples).filter(
    (example) => example.language === language.evalLanguage,
  );
  const { onEditorMount, insertExpression } = usePlaygroundEditors({ run: runner.run, pathInsertion });
  useMarkers(evaluator.response);

  return (
    <div className={`flex h-full min-h-0 ${className ?? ""}`}>
      <div className="flex min-h-0 w-1/2 flex-col border-r border-border">
        <VerticalSplit
          storageKey="expressions:editor-split"
          defaultTopHeight={rowsToPaneHeight(language.editorRows)}
          top={
            <EditorPane
              label="Expression"
              actions={<RunControls evaluator={runner} label={showingSamples ? "Run all" : "Run"} />}
              hint={
                <ExamplePicker examples={forLanguage} onPick={({ source, input }) => update({ source, input })} />
              }
            >
              <MonacoEditor
                value={state.source}
                onChange={(source) => update({ source: source ?? "" })}
                language={language.editorLanguage}
                path={SOURCE_MODEL_PATH}
                height="100%"
                beforeMount={registerLanguages}
                onMount={onEditorMount}
              />
            </EditorPane>
          }
          bottom={
            <EditorPane
              label="Input"
              hint={
                <span
                  className={`truncate text-[11px] ${
                    parsedInput.error
                      ? "text-destructive"
                      : "text-muted-foreground/70"
                  }`}
                  title={parsedInput.error ?? undefined}
                >
                  {parsedInput.error ?? "YAML or JSON"}
                </span>
              }
              actions={
                samples.length > 1 ? (
                  <SampleNavigator samples={samples} input={state.input} onSelect={(input) => update({ input })} />
                ) : undefined
              }
            >
              <MonacoEditor
                value={state.input}
                onChange={(input) => update({ input: input ?? "" })}
                language="yaml"
                path={INPUT_MODEL_PATH}
                height="100%"
                onMount={onEditorMount}
              />
            </EditorPane>
          }
        />
      </div>

      <PlaygroundOutput
        tab={outputTab}
        onTabChange={setOutputTab}
        language={language}
        spec={activeSpec}
        document={parsedInput.value}
        source={state.source}
        onInsert={insertExpression}
        formatPath={formatPath}
        reference={reference}
        result={{
          view: resultView,
          onViewChange: setResultView,
          evaluator,
          sampleRuns,
          samples,
          expectation,
          onUseInput: (input) => update({ input }),
        }}
      />
    </div>
  );
}

function ExamplePicker({ examples, onPick }: { examples: Example[]; onPick: (example: Example) => void }) {
  if (examples.length === 0) return null;
  return (
    <Combobox
      options={examples.map(({ name }) => ({ value: name, label: name }))}
      value=""
      allowCustomValue={false}
      placeholder="Load an example…"
      ariaLabel="Load an example"
      className="w-56"
      onChange={(name) => {
        const example = examples.find((candidate) => candidate.name === name);
        if (example) onPick(example);
      }}
    />
  );
}

function PlaygroundOutput({
  tab,
  onTabChange,
  language,
  spec,
  document,
  source,
  onInsert,
  formatPath,
  reference,
  result,
}: {
  tab: string;
  onTabChange: (tab: string) => void;
  language: PlaygroundLanguage;
  spec: GomplateSpec;
  document: unknown;
  source: string;
  onInsert: (expression: string) => void;
  formatPath: FormatPath | undefined;
  reference: ExpressionPlaygroundProps["reference"];
  result: ComponentProps<typeof ResultView>;
}) {
  const { catalogue, editorLanguage } = language;
  const referenceUrl = catalogue ? reference?.[catalogue] : undefined;
  return (
    <div className="flex min-h-0 w-1/2 flex-col">
      <div className="border-b border-border px-4">
        <Tabs
          tabs={[
            { id: "result", label: "Result" },
            { id: "graph", label: "Object graph" },
            { id: "tokens", label: "Tokens" },
            ...(referenceUrl
              ? [{ id: "spec", label: "Reference" }]
              : catalogue
                ? [{ id: "spec", label: "Functions", count: spec[catalogue].functions.length }]
                : []),
          ]}
          value={tab}
          onChange={onTabChange}
        />
      </div>

      <div className="min-h-0 flex-1">
        {tab === "result" && <ResultView {...result} />}
        {tab === "graph" && (
          <GraphPanel
            document={document}
            languageId={editorLanguage}
            onInsert={onInsert}
            {...(formatPath ? { formatPath } : {})}
          />
        )}
        {tab === "tokens" && <TokensPanel source={source} languageId={editorLanguage} />}
        {tab === "spec" && referenceUrl && <ReferencePanel url={referenceUrl} title={`${language.label} reference`} />}
        {tab === "spec" && catalogue && !referenceUrl && <SpecPanel flavour={catalogue} spec={spec} />}
      </div>
    </div>
  );
}

function usePlaygroundState({ value, onChange, defaultValue, offered }: {
  value: PlaygroundState | undefined;
  onChange: ExpressionPlaygroundProps["onChange"];
  defaultValue: PlaygroundState | undefined;
  offered: PlaygroundLanguage[];
}) {
  const [uncontrolled, setUncontrolled] = useState<PlaygroundState>(
    () => defaultValue ?? { ...EMPTY_STATE, language: offered[0]?.id ?? "cel" },
  );
  const state = value ?? uncontrolled;
  const update = useCallback((patch: Partial<PlaygroundState>) => {
    const next = { ...state, ...patch };
    if (!value) setUncontrolled(next);
    onChange?.(next);
  }, [state, value, onChange]);
  return { state, update };
}

function usePlaygroundCatalogue({ apiBase, spec, environment }: {
  apiBase: string;
  spec: GomplateSpec | undefined;
  environment: unknown;
}) {
  const [served, setServed] = useState<GomplateSpec>();
  const catalogue = spec ?? served;
  const activeSpec = useMemo(() => mergeSpec(packagedSpec, catalogue), [catalogue]);
  const latest = useLatest({ environment, catalogue });

  // Monaco registers languages before creating the first model. The catalogue
  // fetch and editor mount can finish in either order.
  const registered = useRef<RegisteredLanguages | null>(null);
  const registerLanguages = useCallback((monaco: Monaco) => {
    const current = latest.current.catalogue;
    registered.current = registerGomplateLanguages(monaco, {
      environment: () => latest.current.environment,
      ...(current ? { spec: current } : {}),
    });
  }, [latest]);

  useEffect(() => {
    if (spec) return;
    const controller = new AbortController();
    void fetchSpec(apiBase, controller.signal).then((next) => {
      if (!controller.signal.aborted) setServed(next);
    });
    return () => controller.abort();
  }, [apiBase, spec]);

  useEffect(() => {
    if (catalogue) registered.current?.setSpec(catalogue);
  }, [catalogue]);

  return { activeSpec, registerLanguages };
}

function usePlaygroundExamples(apiBase: string, examples: Example[] | undefined) {
  const [fetched, setFetched] = useState<Example[]>();
  useEffect(() => {
    if (examples) return;
    const controller = new AbortController();
    void fetchExamples(apiBase, controller.signal).then((next) => {
      if (!controller.signal.aborted && next) setFetched(next);
    });
    return () => controller.abort();
  }, [apiBase, examples]);
  return examples ?? fetched ?? NO_EXAMPLES;
}

function usePlaygroundEditors({ run, pathInsertion }: { run: Evaluator["run"]; pathInsertion: "caret" | "replace" }) {
  const applyTheme = useEditorTheme();
  const runRef = useLatest(run);
  const sourceEditor = useRef<Parameters<typeof registerRunAction>[0] | null>(null);
  const onEditorMount = useCallback(
    (editor: Parameters<typeof registerRunAction>[0], monaco: Monaco) => {
      applyTheme();
      registerRunAction(editor, monaco, () => runRef.current());
      if (editor.getModel()?.uri.toString() === SOURCE_MODEL_PATH)
        sourceEditor.current = editor;
    },
    [applyTheme, runRef],
  );

  const insertExpression = useCallback((expression: string) => {
    const editor = sourceEditor.current;
    if (!editor) return;
    const range = pathInsertion === "replace" ? editor.getModel()?.getFullModelRange() : editor.getSelection();
    if (!range) return;
    editor.executeEdits("object-graph", [
      { range, text: expression, forceMoveMarkers: true },
    ]);
    editor.focus();
  }, [pathInsertion]);
  return { onEditorMount, insertExpression };
}

function EditorPane({
  label,
  hint,
  actions,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex h-full min-h-0 flex-col bg-background">
      <header className="flex h-[33px] shrink-0 items-center justify-between gap-2 px-4 py-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {label}
          </h2>
          {hint}
        </div>
        {actions}
      </header>
      <div className="min-h-0 flex-1 [&_[data-slot=monaco-editor]]:h-full [&_[data-slot=monaco-editor]]:rounded-none [&_[data-slot=monaco-editor]]:border-0 [&_[data-slot=monaco-editor]]:border-t">
        {children}
      </div>
    </section>
  );
}

/**
 * Mirrors a compile error onto the editor as a marker, so the position the
 * server reported is visible where the mistake is rather than only in the
 * result panel.
 */
function useMarkers(response: EvalResponse | null) {
  useEffect(() => {
    const model = monacoEditor.editor
      .getModels()
      .find((candidate) => candidate.uri.toString() === SOURCE_MODEL_PATH);
    if (!model) return;

    const error = response?.error;
    if (!error?.line) {
      monacoEditor.editor.setModelMarkers(model, "expressions", []);
      return;
    }

    const column = error.column ?? 1;
    monacoEditor.editor.setModelMarkers(model, "expressions", [
      {
        severity: monacoEditor.MarkerSeverity.Error,
        message: error.message,
        startLineNumber: error.line,
        startColumn: column,
        endLineNumber: error.line,
        endColumn: column + 1,
      },
    ]);
  }, [response]);
}
