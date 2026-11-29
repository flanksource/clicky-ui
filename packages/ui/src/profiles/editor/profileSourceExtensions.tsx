import type { PostExtension, PreExtension } from "../../components/json-schema-form-runtime-types";
import type { QueryBrowserCompletionField } from "../../data/query-browser/QueryBrowser.completion";
import type { ProfileWizardDraft } from "../wizard/profileWizardModel";
import { sampleFieldPaths } from "./samplePaths";
import { UnwrapPreviewList } from "./UnwrapPreviewList";
import type { UnwrapRuleDraft } from "./useUnwrapPreviews";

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
