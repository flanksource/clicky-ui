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
