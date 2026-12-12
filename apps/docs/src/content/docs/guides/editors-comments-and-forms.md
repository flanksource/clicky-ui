---
title: Editors, comments and forms
description: MdxEditorField handle and line-aware errors, comment loading and error states, FileDropzone, KeyValueField, KeyValueList grid, component-matched form controls, confirm reasons and FieldDiff.
---

Everything here is props-only and works on React 18 and 19. No component fetches data or reads the router.

## MdxEditorField

Import from `@flanksource/clicky-ui/mdx-editor` (the editor chunk loads on demand).

```tsx
import { MdxEditorField, type MdxEditorHandle } from "@flanksource/clicky-ui/mdx-editor";

const editor = useRef<MdxEditorHandle>(null);

<div className="h-[32rem]">
  <MdxEditorField
    ref={editor}
    fullHeight
    value={markdown}
    onChange={setMarkdown}
    onError={(error) => report(error)}
    wrapEditor={(rich) => <FormulaContext.Provider value={ctx}>{rich}</FormulaContext.Provider>}
    toolbar={{ extra: <InsertFormulaButton /> }}
  />
</div>;
```

- **Imperative handle.** `ref` exposes `getMarkdown()`, `setMarkdown(md)`, `focus()` and `insertMarkdown(md)`. They work on the rich editor and, while it is unavailable (loading, a parse error, a failed import), on the source textarea. `setMarkdown` reports the new text through `onChange`; `insertMarkdown` inserts at the cursor (at the selection in the textarea).
- **`fullHeight`.** The field takes the height of its container and scrolls the document inside it with the toolbar pinned. The container must have a height.
- **Line-aware parse errors.** A failed parse renders an alert with the message, `(line N, column M)` and a snippet of the source around the failure with a caret under the column, above the source textarea that stands in for the editor. The same information reaches `onError` as `{ kind: "parse", message, source, line?, column?, snippet? }`. MDXEditor reports only the error text, so the field recovers the position by parsing the source again with the editor's own syntax extensions; if a message quotes a position (`(3:15)`, `line 3, column 15`) that is used when the parser gave none.
- **Import failure.** If the editor chunk fails to load the field shows `Rich text editor could not be loaded: <message>`, calls `onError({ kind: "load", message })`, keeps the source textarea editable, and offers Retry (a failed import is not cached).
- **`wrapEditor`.** Wraps only the rich editor, so toolbar extras and JSX block editors can read host context providers.

## CommentProvider `loading` and `error`

```tsx
<CommentProvider comments={comments} config={config} loading={query.isLoading} error={query.error} onRetry={query.refetch}>
  <CommentSidePanel />
</CommentProvider>
```

`CommentSidePanel` shows a loading status while `loading` is true (instead of "No open comments"), and a destructive alert with the error message when `error` is set (an `Error` or a string), with a Retry button when `onRetry` is supplied. Either keeps the panel on screen even when the rail is closed and no comments loaded. Loaded comments stay visible next to an error from a failed refresh.

## FileDropzone

```tsx
<FileDropzone
  accept=".pdf,.csv"
  maxSize={5 * 1024 * 1024}
  upload={(file, { onProgress, signal }) => uploadWithXhr(file, { onProgress, signal })}
  onUploaded={(file, result) => attach(result)}
/>
```

Drag files onto the zone or click it. Files are checked against `accept` (`<input accept>` syntax) and `maxSize` first; rejected files are listed with the reason and never reach `upload`. Each accepted file uploads immediately with its own progress (`onProgress(fraction)`, 0 to 1) and `AbortSignal`. Cancel aborts the signal; a rejected upload shows its message with Retry; "Retry failed (n)" restarts failed uploads only (not uploaded, cancelled or rejected files). `multiple={false}` keeps one file and replaces it on the next selection. In-flight uploads are aborted on unmount.

## KeyValueField

```tsx
<KeyValueField value={params} onChange={setParams} onValidityChange={setValid} />
<KeyValueField value={entries} onChange={setEntries} output="entries" />
```

Rows have stable ids, so renaming a key edits the same input and keeps focus. A duplicate key and a value with no key are flagged inline and `onChange` is not called while any row is invalid, so the host never stores a value that lost data; `onValidityChange` reports when that changes (to disable Save). Blank rows are ignored. `output="record"` (default) emits a `Record<string, string>`; `output="entries"` emits ordered `{ key, value }` rows. `renderValue` swaps the value input (a select, a masked field). A parent that passes a different `value` reloads the rows.

## KeyValueList

`layout="grid"` renders two columns from `sm` up, each label above its value, for record-detail sections. `hideEmpty` skips items whose value is `null`, `undefined`, `""` or `"—"` (zero and `false` are kept), and shows `emptyMessage` when nothing is left.

## JsonSchemaForm custom controls matched by `x-clicky-component`

A form extension's `formats` renderer is selected by the field's `format` and also by its `x-clicky-component`, so a schema can keep a standard `format` (or none) and name the control separately:

```json
{ "type": "string", "x-clicky-component": "amount" }
```

```tsx
defineFormExtension({ name: "money", formats: { amount: ({ value, onChange, fieldId, readOnly, ctx }) => <AmountInput id={fieldId} path={ctx.instancePath} … /> } });
```

The renderer receives `fieldId` (the id the form's label points at), `readOnly`, and `ctx.instancePath`. A registered `format` wins when both match; an `x-clicky-component` no extension registers is ignored.

## ConfirmDialog and useConfirm reason

```tsx
<ConfirmDialog open title="Reject 3 requests?" confirmLabel="Reject" variant="destructive"
  reason={{ label: "Rejection reason", placeholder: "Why?", required: true }}
  onConfirm={(reason) => reject(reason)} onCancel={close} />

const { confirmWithReason, dialog } = useConfirm();
const answer = await confirmWithReason({ title: "Reject?", reason: { required: true } });
if (answer) reject(answer.reason);
```

`reason` adds a text field (`label` defaults to "Reason"). While it is `required` and blank the confirm button is disabled. `onConfirm` receives the trimmed text (`undefined` when there is no reason field). `confirmWithReason` resolves `{ reason }` or `null` when cancelled; `confirm` still resolves a boolean and does not take a `reason`.

## FieldDiff

```tsx
<FieldDiff
  columnLabels={{ location: "Written to" }}
  rows={[
    { field: "Tax type", before: "INPUT2", after: "NONE", location: "accounts.tax_type" },
    { field: "Parent", before: undefined, after: "6000", location: "accounts.parent_code" },
  ]}
/>
```

A table of `{ field, before, after, location? }` for structured records, next to `CodeDiff` (which diffs text). Changed rows are tinted (before as removed, after as added) and carry a screen-reader "changed"; equality is structural (`fieldValuesEqual`), and a row can set `changed` to override it. Absent (`undefined`) and empty (`null` or `""`) values are named, not blank. `renderValue(value, { row, side })` replaces the cell renderer (`FieldDiffValue` is the default); the location column appears when any row has a location; `emptyMessage` replaces the table when there are no rows.
