import type { ReactNode } from "react";
import type { PostExtension, PreExtension } from "../../components/json-schema-form-runtime-types";
import type { QueryBrowserCompletionField } from "../../data/query-browser/QueryBrowser.completion";
import type { ProfileWizardDraft } from "../wizard/profileWizardModel";
import { sampleFieldPaths } from "./samplePaths";
import { useUnwrapPreviews, type RulePreview, type UnwrapRuleDraft } from "./useUnwrapPreviews";

type Row = Record<string, unknown>;

const NO_INDEX_FIELDS_HINT = "Index fields fill in once a connection and index are chosen.";

/**
 * sourceFieldNames turns every field marked `x-clicky-field-names` — a single
 * name or a list, at any depth — into a picker of the index's mapped fields with
 * their types, merged with the dotted paths the sampled documents carry (a
 * Jaeger `tags` list is not always a mapped leaf). The index's type wins where
 * both know a path. Typed values still commit: a wildcard (`process.*`) or a
 * field neither knows is legitimate. Until the index is known the field stays the
 * plain text control its schema describes, with a hint saying why.
 */
export function sourceFieldNames({
  indexFields,
  rows,
}: {
  indexFields: QueryBrowserCompletionField[];
  rows: Row[];
}): PreExtension {
  const byName = new Map<string, { value: string; label: string; description: string }>();
  for (const { path, types } of sampleFieldPaths(rows)) {
    byName.set(path, { value: path, label: path, description: `${types.join(", ")} · sampled` });
  }
  for (const { name, types } of indexFields) {
    byName.set(name, { value: name, label: name, description: (types ?? []).join(", ") });
  }
  const options = [...byName.values()].sort((a, b) => a.value.localeCompare(b.value));
  return (field, ctx) => {
    if (ctx.prop["x-clicky-field-names"] !== true) return field;
    const hint = indexFields.length === 0 ? [field.helper ?? field.description, NO_INDEX_FIELDS_HINT].filter(Boolean).join(" ") : undefined;
    const hinted = hint ? { ...field, helper: hint } : field;
    if (options.length === 0) return hinted;
    return field.kind === "array"
      ? { ...hinted, options, allowCustomValue: true }
      : { ...hinted, kind: "enum", options, allowCustomValue: true };
  };
}

const KIND_LABELS: Record<string, string> = { key_values: "Key/values", json: "JSON" };

/**
 * unwrapPreviews shows, under a list marked `x-clicky-preview: "unwrap"`, what
 * each rule does to its field: the value as the backend holds it and the value
 * after unwrapping, or the error unwrap raised. Both come from the server (see
 * useUnwrapPreviews); nothing here unwraps.
 */
export function unwrapPreviews(draft: ProfileWizardDraft): PostExtension {
  return (field, nodes) => {
    if (field.schema["x-clicky-preview"] !== "unwrap") return nodes;
    const rules = Array.isArray(field.value) ? field.value : [];
    if (rules.length === 0) return nodes;
    return {
      ...nodes,
      value: (
        <>
          {nodes.value}
          <UnwrapPreviewList draft={draft} rules={rules as UnwrapRuleDraft[]} />
        </>
      ),
    };
  };
}

function UnwrapPreviewList({ draft, rules }: { draft: ProfileWizardDraft; rules: UnwrapRuleDraft[] }) {
  const state = useUnwrapPreviews(draft);
  return (
    <div data-unwrap-previews className="mt-2 space-y-2">
      {state.status === "loading" ? <p className="text-xs text-muted-foreground">Previewing the rules against the source…</p> : null}
      {state.status === "error" ? <Failure message={state.message} /> : null}
      {state.status === "ready"
        ? rules.map((rule, index) => {
            const preview = state.previews[index];
            return preview ? <UnwrapPreviewCard key={index} rule={rule} preview={preview} sampled={state.sampled} /> : null;
          })
        : null}
    </div>
  );
}

function UnwrapPreviewCard({ rule, preview, sampled }: { rule: UnwrapRuleDraft; preview: RulePreview; sampled: number }) {
  const field = typeof rule.field === "string" && rule.field !== "" ? rule.field : "(no field)";
  const kind = typeof rule.as === "string" ? (KIND_LABELS[rule.as] ?? rule.as) : "";
  return (
    <div data-unwrap-preview={field} className="rounded-md border bg-muted/30 p-2 text-xs">
      <div className="mb-1 font-medium">
        {field}
        {kind ? <span className="font-normal text-muted-foreground"> as {kind}</span> : null}
      </div>
      {preview.status === "invalid" ? <Failure message={preview.error ?? "the server returned no error text"} /> : null}
      {preview.status === "missing" ? (
        <p className="text-muted-foreground">None of the {sampled} sampled rows carries this field.</p>
      ) : null}
      {preview.status === "applied" || preview.status === "failed" ? (
        <>
          <p className="mb-1 text-muted-foreground">Sampled row {preview.row + 1}</p>
          <div className="grid gap-2 @md:grid-cols-2">
            <Value heading="Now" value={preview.before} />
            {preview.status === "applied" ? (
              <Value heading="After unwrapping" value={preview.after} />
            ) : (
              <Failure message={preview.error ?? "the server returned no error text"} />
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Value({ heading, value }: { heading: string; value: unknown }): ReactNode {
  return (
    <div className="min-w-0">
      <div className="mb-0.5 text-muted-foreground">{heading}</div>
      <pre className="max-h-40 overflow-auto rounded bg-background p-1.5 font-mono">{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}

function Failure({ message }: { message: string }) {
  return (
    <p role="alert" className="text-destructive">
      {message}
    </p>
  );
}
