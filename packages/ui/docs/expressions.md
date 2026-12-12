# Expression language support

Monaco language support and a playground for the expression languages gomplate evaluates: CEL, Go templates (bare and embedded in YAML/JSON/text), and JSONPath.

Two entries, so a host that only wants highlighting in its own editor does not pull React and the Monaco editor in with it:

```ts
import { registerGomplateLanguages } from "@flanksource/clicky-ui/expressions";
import { ExpressionPlayground } from "@flanksource/clicky-ui/expressions/playground";
```

## Language support

```ts
import * as monaco from "monaco-editor";
import { registerGomplateLanguages } from "@flanksource/clicky-ui/expressions";

const languages = registerGomplateLanguages(monaco);
```

Registers `cel`, `gomplate`, `yaml-gomplate`, `json-gomplate`, `text-gomplate` and `jsonpath` with tokenizers, completion, hover documentation and colour themes.

With `@monaco-editor/react`, register in `beforeMount` — a model created before registration resolves to plaintext and is never revisited.

### Your own functions

The catalogue baked in is gomplate's. A host binary registers more on top and serves the result from its `GET /api/spec`; fold it in with `setSpec`:

```ts
fetch("/api/spec")
  .then((r) => r.json())
  .then((served) => languages.setSpec(served));
```

No new grammar is involved. The tokenizers match any dotted call and dispatch on word lists — `namespaces`, `globalFunctions`, `memberFunctions`, `macros` — so `catalog.query(…)` highlights the moment `catalog` joins `namespaces`.

### Completing the document

Pass `environment` to complete the keys of the document being evaluated against, not just the function catalogue:

```ts
registerGomplateLanguages(monaco, { environment: () => currentDocument });
```

A getter, not a value: registration happens once, before the first editor mounts, while the document keeps being edited.

## The playground

```tsx
import { ExpressionPlayground } from "@flanksource/clicky-ui/expressions/playground";

<ExpressionPlayground apiBase="/playground/api" />;
```

Renders the expression editor, the input document, and the Result / Object graph / Tokens / Functions panels. Deliberately shell-less — a host frames it with its own navigation.

A host whose evaluation has side effects or a typed destination can also pass:

- `expectation`: `{ options, rules, validate }`. The Result tab shows the allowed values and rules above the result, highlights the option the result names, and reports `validate`'s issues or **Valid**.
- `samples`: with two or more, the Result tab offers **All samples**. It evaluates the expression against each sample one after another, lists the outcome of each (valid / empty / invalid / failed), and **Next failure** steps through the broken ones.

A host that evaluates on its own engine rather than gomplate's handler passes `evaluate`, `spec` and `examples` (so it makes no `/eval`, `/spec` or `/examples` request), plus:

- `formatPath(segments, node)`: the host's syntax for a path picked in the Object graph. `node` is the tree node itself, for a syntax that depends on more than the segments — inside a JSON-encoded column the path restarts at its own root and `node.origin` says where. Return `null` for a node with no expression.
- `pathInsertion`: `caret` (default) writes a picked path at the cursor; `replace` overwrites the expression, for a language whose expression is a path.

clicky-ui's profile editor does exactly this for its CEL and JSONPath testers (`CelTestButton`, `JSONPathField`'s playground): one language each, evaluated by the profile service, with the sampled rows as `samples`. The editors are Monaco, loaded lazily the first time a tester opens, so the host must wrap the app in `MonacoProvider` (Monaco is an optional peer dependency). `JSONPathField` itself lives in the Monaco-free `/components` entry; its playground is opt-in through `<JSONPathPlaygroundProvider playground={JSONPathPlayground}>`, with `JSONPathPlayground` from `/expressions/playground`.

It talks to the Go handler in [`gomplate/playground`](https://github.com/flanksource/gomplate/tree/main/playground), which a host mounts with its own CEL options, template functions and sample documents. **That handler carries no authorization**: mount it behind the same authorization as any other query endpoint.

## Extending the playground

The packaged languages are a default, not a closed set. A host adds its own by listing a `PlaygroundLanguage`:

```tsx
import { UiFunction } from "@flanksource/clicky-ui/icons";
import { ExpressionPlayground, LANGUAGES, type PlaygroundLanguage } from "@flanksource/clicky-ui/expressions/playground";

const formula: PlaygroundLanguage = {
  id: "formula",
  label: "Formula",
  icon: UiFunction,
  section: "Formulas",
  editorLanguage: "formula",   // any Monaco language id, registered below
  evalLanguage: "formula",     // any string; the packaged names stay as suggestions
  description: "Company formulas",
  editorRows: 3,
  evaluate: (request, signal) => evaluateFormula(request, signal), // runs this language in the host
  registerEditorLanguage: (monaco) => registerFormulaLanguage(monaco), // tokenizer, config, completion, themes
};

<ExpressionPlayground languages={[formula, ...LANGUAGES]} evaluate={evaluatePackaged} />;
```

- `PlaygroundLanguage.evaluate` beats the playground-wide `evaluate` for that language, which beats `POST /eval`. The packaged languages keep working unchanged beside it.
- `registerEditorLanguage(monaco)` runs before the editors mount, and again for a language that joins `languages` later; at most once per language object and Monaco instance.
- `themes: { light, dark }` names the Monaco themes for the editors; by default the playground uses its gomplate themes, picked from the `ThemeProvider` and passed to `MonacoEditor`'s `theme` prop (no `.dark` class or `data-theme` observer is involved).
- `section` is any string. `SECTIONS` still lists the built-in order for a host drawing a language rail.

Two slots shape the output pane:

- `renderResult({ evaluator, language, state, samples, expectation, update, defaultResult })` replaces the Result tab's body for the current input. Put rich data in `response.value` and render it here; render or wrap `defaultResult` to keep the built-in view. The **All samples** table is not affected.
- `tabs: [{ id, label, count?, visible?(language), render(context) }]` appends tabs after the built-in ones. Ids must be unique and not one of `result`, `graph`, `tokens`, `spec`; `visible` hides a tab for languages it does not apply to. `context` is the same object `renderResult` receives, so a tab can read the evaluation and call `update({ source })` to edit.

### Evaluating your own payloads

`useEvaluator` runs the packaged request and response. For any other payload or result, use the generic hook it is built on:

```ts
const evaluation = useEvaluation<Query, Rows>(query, {
  evaluate: (payload, signal) => runQuery(payload, signal), // reject on abort
  mode: "automatic",            // or "explicit": only run() evaluates
  debounceMs: 400,              // default 250
  isEmpty: (payload) => !payload.text.trim(), // never sent, never stale
  sessionKey: (payload) => payload.connection, // results and requests belong to a session
  payloadKey: (payload) => payload.text,       // staleness identity; default JSON.stringify
  autoRunStorageKey: "my-host:auto-run",       // persist the toggle; omit to keep it in memory
});
// evaluation.result, .failure ({ cause }), .evaluatedPayload, .pending, .stale, .autoRun, .setAutoRun, .run()
```

A newer run aborts the request in flight (its `AbortSignal`) and discards its late result; changing `sessionKey` drops the previous session's result and request, even if the key later returns. A thrown error (other than by abort) is `failure`, never silently a result.

## `MonacoEditor`

The editors in the playground, `MonacoSchemaEditor` and `DocumentEditor` are all `MonacoEditor` from `@flanksource/clicky-ui/monaco`, which a host can use directly (inside `MonacoProvider`):

| Prop | Purpose |
| --- | --- |
| `theme` | A built-in (`vs`, `vs-dark`, `hc-black`) or host-defined Monaco theme. Without it the theme follows the `ThemeProvider`. Monaco's theme is page-wide, so an editor without a `theme` keeps whatever another mounted editor asked for instead of resetting it; the most recently mounted request wins a conflict. |
| `options` | Monaco construction options merged over clicky-ui's defaults. `readOnly` and `overflowWidgetsDomNode` have their own props and are rejected here. Memoise the object. |
| `minLines`, `maxLines` | Auto-height: grow with the content (wrapped lines count) from `minLines` (default 1) to `maxLines` (default unbounded), then scroll. Cannot be combined with `height`. |
| `overflowWidgets="floating"` | Render suggest/hover widgets in a fixed layer on `document.body`, stacked with the overlay system so they clear an open modal and are not clipped by the editor frame or a scrolling parent. Read once at mount. |
| `completions`, `completionTriggerCharacters` | `({ model, position, context, token }) => CompletionList`. All editors of a language share one Monaco provider that dispatches by model, so N editors do not each offer every other editor's items; the source is released on unmount. Register the language itself in `beforeMount`. |

## `src/expressions/lang` is generated — do not edit it

The tokenizers come from cel-go's ANTLR grammar, `text/template`'s lexer and gomplate's live function registries, none of which is readable outside a Go toolchain. `scripts/vendor-expressions.ts` clones gomplate, runs its generator, and commits the result:

```sh
pnpm vendor:expressions                          # from github.com/flanksource/gomplate@main
pnpm vendor:expressions --ref v3.2.0             # from a tag
pnpm vendor:expressions --from ../../../gomplate # from a local checkout
pnpm vendor:expressions:check                    # fail if stale or hand-edited
```

The whole language source tree is copied, not just the generated JSON: the completion, hover and path-expression runtime changes with the generated shape, and a second copy would drift within a release. `src/expressions/VENDOR` records the gomplate commit it came from.

A weekly workflow re-runs the vendoring and opens a PR when it changes; a PR touching `src/expressions/lang` runs `vendor:expressions:check` against a fresh clone.

**Fix language behaviour in gomplate, not here.** An edit under `src/expressions/lang` is overwritten by the next vendoring, and `vendor:expressions:check` fails the PR that makes one.
