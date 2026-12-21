import { useState } from "react";
import { resolveActionPath, scalarValues } from "./schemaActionPath";
import type { SchemaActionFormProps } from "./SchemaActionForm";

export function useSchemaActionSubmission({
  client,
  action,
  lockedValues,
  onSuccess,
  method,
  value,
  target,
  canSubmit,
}: Pick<SchemaActionFormProps, "client" | "action"> & {
  lockedValues: SchemaActionFormProps["lockedValues"];
  onSuccess: SchemaActionFormProps["onSuccess"];
  method: string;
  value: Record<string, unknown>;
  target: { name: string; current: string } | undefined;
  canSubmit: boolean;
}) {
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  async function handleSubmit(overrides: Record<string, unknown> = {}) {
    if (!client.submitForm) return;
    const submitted = {
      ...value,
      ...(target ? { [target.name]: target.current } : {}),
      ...overrides,
    };
    if (!canSubmit) {
      setError("Fix the YAML before saving.");
      return;
    }
    setIsSubmitting(true);
    setError("");
    try {
      const path = resolveActionPath(action.path, {
        ...scalarValues(submitted),
        ...lockedValues,
      });
      // Entity update operations do not always encode their identifier in the
      // path. Clicky can expose an entity-scoped PUT on the collection path and
      // use x-clicky.idParam to lock the row id in the action context. Keep
      // locked values out of the editable form, but include any values that
      // were not consumed by path placeholders in the request body.
      const pathParams = new Set(
        Array.from(action.path.matchAll(/\{([^{}]+)\}/g), (match) => match[1]),
      );
      const lockedBodyValues = Object.fromEntries(
        Object.entries(lockedValues ?? {}).filter(
          ([name]) => !pathParams.has(name),
        ),
      );
      const response = await client.submitForm(
        path,
        method,
        { ...submitted, ...lockedBodyValues },
        {
          Accept: "application/json+clicky",
        },
      );
      if (response.error) {
        setError(response.error);
        return;
      }
      onSuccess?.(response);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : String(err ?? "Unknown error"),
      );
    } finally {
      setIsSubmitting(false);
    }
  }
  return { handleSubmit, isSubmitting, error, setError };
}
