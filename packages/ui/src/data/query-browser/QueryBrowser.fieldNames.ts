import type { PreExtension } from "../../components/json-schema-form-runtime-types";
import type { QueryBrowserCompletion } from "./QueryBrowser.completion";

/**
 * fieldNameOptions turns every options field marked `x-clicky-field-names`
 * into a dropdown of the inspected index's field names. Typed values still
 * commit, since a field list may hold a wildcard (`process.*`) or a field the
 * inspection has not seen. Without an inspected index the field stays the
 * plain free-text list its schema describes.
 */
export function fieldNameOptions(
  completion: QueryBrowserCompletion | undefined,
): PreExtension {
  const fields = completion?.kind === "json-fields" ? completion.fields : [];
  const options = [...fields]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((field) => ({
      value: field.name,
      label: field.name,
      ...(field.types?.length ? { description: field.types.join(", ") } : {}),
    }));
  return (field, ctx) =>
    ctx.prop["x-clicky-field-names"] === true && options.length > 0
      ? { ...field, options, allowCustomValue: true }
      : field;
}
