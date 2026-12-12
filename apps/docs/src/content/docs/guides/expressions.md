---
title: Expressions
description: Add expression language support to Monaco or embed the evaluation playground.
---

Clicky UI provides Monaco support for CEL, Go templates, and JSONPath. Use `@flanksource/clicky-ui/expressions` to register languages in an existing editor, or `@flanksource/clicky-ui/expressions/playground` to embed the React editing and evaluation surface.

## Register editor languages

Install Monaco alongside Clicky UI for a host-managed editor:

```sh
pnpm add @flanksource/clicky-ui monaco-editor
```

Register the languages before creating the first editor model:

```ts
import * as monaco from "monaco-editor";
import { registerGomplateLanguages } from "@flanksource/clicky-ui/expressions";

const languages = registerGomplateLanguages(monaco, {
  environment: () => ({ service: { name: "example", replicas: 3 } }),
});

const container = document.getElementById("expression-editor");
if (!container) throw new Error("Missing expression-editor container");

const editor = monaco.editor.create(container, {
  language: "cel",
  value: "service.replicas > 1",
});

export function disposeEditor() {
  editor.dispose();
  languages.dispose();
}
```

The host supplies the `expression-editor` element with a non-zero height and configures Monaco's workers for its bundler. With `@monaco-editor/react`, register in `beforeMount` so the initial model receives its language. The registration entry point does not import the React playground or bundle a Monaco instance.

| Language ID     | Editor content                      |
| --------------- | ----------------------------------- |
| `cel`           | CEL expressions                     |
| `gomplate`      | Go templates                        |
| `yaml-gomplate` | Go templates embedded in YAML       |
| `json-gomplate` | Go templates embedded in JSON       |
| `text-gomplate` | Go templates embedded in plain text |
| `jsonpath`      | JSONPath expressions                |

Registration supplies tokenizers, completion, hover documentation, and themes. Use an `environment` getter that reads the current input document to complete document keys as the input changes.

## Host function catalog

The package contains gomplate's function catalog. When the host adds functions, load its served spec into the registration handle so completion and hover match the running server:

```ts
const response = await fetch("/playground/api/spec");
if (!response.ok) {
  throw new Error(`Could not load expression spec: HTTP ${response.status}`);
}
languages.setSpec(await response.json());
```

`setSpec` merges the host spec with the packaged catalog. The host response must follow the exported `GomplateSpec` shape.

## Embed the playground

The playground includes expression and input editors plus Result, Object graph, Tokens, and Functions panels. Evaluation uses a host API; language registration alone does not evaluate expressions.

```tsx
import { ExpressionPlayground } from "@flanksource/clicky-ui/expressions/playground";
import { DensityProvider, ThemeProvider } from "@flanksource/clicky-ui/hooks";
import "@flanksource/clicky-ui/styles.css";

export function ExpressionsPage() {
  return (
    <ThemeProvider>
      <DensityProvider>
        <div className="flex h-dvh min-h-0 flex-col">
          <ExpressionPlayground apiBase="/playground/api" />
        </div>
      </DensityProvider>
    </ThemeProvider>
  );
}
```

The host owns navigation and gives the playground a bounded height. If the application already provides theme and density contexts, mount the playground inside them.

### JSONPath fields

`JSONPathField` (and the forms that embed it, such as the secret picker's Helm values) is exported from `@flanksource/clicky-ui/components`, which never imports Monaco. Its full-size playground is opt-in: wrap the field, or a whole form, in `JSONPathPlaygroundProvider` with `JSONPathPlayground` from `@flanksource/clicky-ui/expressions/playground`. Without a provider the field keeps its input and JSON-path dropdown and has no **Open playground…** action.

```tsx
import { JSONPathField, JSONPathPlaygroundProvider } from "@flanksource/clicky-ui/components";
import { JSONPathPlayground } from "@flanksource/clicky-ui/expressions/playground";

<JSONPathPlaygroundProvider playground={JSONPathPlayground}>
  <JSONPathField aria-label="Records" json={sample} value={path} onChange={setPath} />
</JSONPathPlaygroundProvider>;
```

| Prop | Purpose |
| --- | --- |
| `apiBase` | Mounted API prefix; defaults to `/api`. Supply it without a trailing slash. |
| `languages` | Offered language configurations; defaults to all supported playground languages. |
| `examples` | Samples to offer. When omitted, the playground requests them from the host. |
| `spec` | Host function catalog. When supplied, the playground does not request `/spec`. |
| `evaluate` | Host evaluator used instead of `POST /eval`. |
| `executionMode` | `"explicit"` evaluates only on Run; `"automatic"` (default) also evaluates as the author types. |
| `samples` | Inputs the expression should hold for. With two or more, the Result tab offers **All samples**. |
| `expectation` | Allowed values, rules and a `validate` function for the result. Shown above the result with a verdict. |
| `formatPath` | Host syntax for paths inserted from the object graph. |
| `value`, `onChange` | Controlled editing state and its change callback. |
| `defaultValue` | Initial state for an uncontrolled playground. |

### Check results, cover every sample

When evaluation has side effects, use `executionMode="explicit"` so it runs only on **Run**. When the result feeds a typed field, pass its allowed values and a validator. When several inputs exist, pass them as `samples`:

```tsx
import { ExpressionPlayground } from "@flanksource/clicky-ui/expressions/playground";

<ExpressionPlayground
  executionMode="explicit"
  evaluate={evaluateOnServer}
  expectation={{
    options: [{ value: "F", label: "Female" }, { value: "M", label: "Male" }],
    rules: ["String", "Required"],
    validate: (response) => (["F", "M"].includes(response.result) ? [] : ["Not an allowed value"]),
  }}
  samples={rows.map((row) => ({ id: row.id, label: `Row ${row.id}`, input: JSON.stringify(row) }))}
/>;
```

**All samples** evaluates the samples one after another, never in parallel, so functions with side effects see them in order. It lists each sample's outcome (valid, empty, invalid or failed), and **Next failure** steps through the broken ones.

The API prefix must expose these routes:

| Route | Contract |
| --- | --- |
| `GET /spec` | Host function catalog in `GomplateSpec` format. |
| `GET /examples` | Sample array with `name`, `language`, `source`, and `input` strings. |
| `POST /eval` | Receives `language`, `source`, optional `input`, and optional template delimiters. Returns `result`, `durationMs`, and optional `value`, `type`, or an error with `message`, `line`, and `column`. |

Mount the gomplate playground handler behind the host application's authentication and authorization. Access control belongs to the host; the handler does not provide it.

## Add your own language to the playground

The packaged languages are a default. List a `PlaygroundLanguage` to offer a host language beside them:

```tsx
import { UiFunction } from "@flanksource/clicky-ui/icons";
import { ExpressionPlayground, LANGUAGES, type PlaygroundLanguage } from "@flanksource/clicky-ui/expressions/playground";

const formula: PlaygroundLanguage = {
  id: "formula",
  label: "Formula",
  icon: UiFunction,
  section: "Formulas",
  editorLanguage: "formula",
  evalLanguage: "formula",
  description: "Company formulas",
  editorRows: 3,
  evaluate: (request, signal) => evaluateFormula(request, signal),
  registerEditorLanguage: (monaco) => registerFormulaLanguage(monaco),
};

<ExpressionPlayground languages={[formula, ...LANGUAGES]} evaluate={evaluatePackaged} />;
```

| Field | Purpose |
| --- | --- |
| `editorLanguage` | Any Monaco language id. Register it in `registerEditorLanguage`. |
| `evalLanguage` | Any string. The packaged names (`cel`, `gotemplate`, `jsonpath`, `javascript`) stay as suggestions. |
| `evaluate` | Runs this language in the host. It takes precedence over the playground-wide `evaluate` prop, which takes precedence over `POST /eval`. |
| `registerEditorLanguage` | Receives the Monaco instance before the editors mount, and again when the language joins `languages` later. It runs at most once per language object and Monaco instance. |
| `themes` | `{ light, dark }` Monaco theme names. Defaults to the gomplate themes, selected from `ThemeProvider`. |
| `section` | Any string. |

Two props shape the output pane:

| Prop | Purpose |
| --- | --- |
| `renderResult` | `({ evaluator, language, state, samples, expectation, update, defaultResult }) => ReactNode` replaces the Result tab body for the current input. Put rich data in `response.value`. Render or wrap `defaultResult` to keep the built-in view. The **All samples** table is unchanged. |
| `tabs` | `{ id, label, count?, visible?(language), render(context) }[]` adds tabs after the built-in ones. Ids must be unique and not `result`, `graph`, `tokens` or `spec`. `render` receives the same context as `renderResult`, so a tab can call `update({ source })`. |

### Evaluate your own payloads

`useEvaluator` runs the packaged request and response. For another payload or result type, use `useEvaluation`, which it is built on:

```ts
import { useEvaluation } from "@flanksource/clicky-ui/expressions/playground";

const evaluation = useEvaluation<Query, Rows>(query, {
  evaluate: (payload, signal) => runQuery(payload, signal),
  debounceMs: 400,
  isEmpty: (payload) => !payload.text.trim(),
  sessionKey: (payload) => payload.connection,
  payloadKey: (payload) => payload.text,
  autoRunStorageKey: "my-host:auto-run",
});
```

| Option | Behavior |
| --- | --- |
| `evaluate` | Receives the payload and an `AbortSignal`. Reject on abort. |
| `mode` | `"automatic"` (default) re-runs, debounced, while auto-run is on. `"explicit"` runs only on `run()`. |
| `debounceMs` | Quiet period before an automatic run. Defaults to 250. |
| `isEmpty` | An empty payload is never sent, clears the result, and is never stale. |
| `sessionKey` | Results and in-flight requests belong to a session. A change drops the previous session's, even if the key later returns. |
| `payloadKey` | Staleness identity. Defaults to `JSON.stringify`. |
| `autoRunStorageKey` | localStorage key for the auto-run toggle. Not persisted when omitted. |

The hook returns `result`, `failure` (`{ cause }` when `evaluate` rejected for a reason other than abort), `evaluatedPayload`, `pending`, `stale`, `autoRun`, `setAutoRun` and `run`. A newer run aborts the request in flight and discards its late result.

## Use `MonacoEditor` directly

The playground's editors, `MonacoSchemaEditor` and `DocumentEditor` are all `MonacoEditor` from `@flanksource/clicky-ui/monaco`, mounted inside `MonacoProvider`.

| Prop | Purpose |
| --- | --- |
| `theme` | A built-in (`vs`, `vs-dark`, `hc-black`) or host-defined Monaco theme. Without it the theme follows `ThemeProvider`. Monaco's theme is page-wide, so an editor without a `theme` keeps the one another mounted editor requested instead of resetting it. When requests conflict, the most recently mounted wins. |
| `options` | Monaco construction options merged over the defaults. `readOnly` and `overflowWidgetsDomNode` have their own props and are rejected here. Memoise the object. |
| `minLines`, `maxLines` | Auto-height. The editor grows with its content, wrapped lines included, from `minLines` (default 1) to `maxLines` (default unbounded), then scrolls. Cannot be combined with `height`. |
| `overflowWidgets="floating"` | Renders suggest and hover widgets in a fixed layer on `document.body`, stacked with the overlay system so they clear an open modal and are not clipped by the editor frame or a scrolling parent. Read once at mount. |
| `completions`, `completionTriggerCharacters` | `({ model, position, context, token }) => CompletionList`. All editors of a language share one Monaco provider that dispatches by model, so editors do not offer each other's items. The source is released on unmount. Register the language itself in `beforeMount`. |
