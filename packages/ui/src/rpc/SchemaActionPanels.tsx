import { lazy, Suspense } from "react";
import { JsonSchemaForm } from "../components/JsonSchemaForm";
import type {
  JsonSchemaFormProps,
  JsonSchemaObject,
} from "../components/json-schema-form-types";
import type { MonacoValidationState } from "../monaco/types";

const LazyMonacoSchemaEditor = lazy(() =>
  import("../monaco/MonacoSchemaEditor").then((module) => ({
    default: module.MonacoSchemaEditor,
  })),
);

export function SchemaActionFields({
  schema,
  value,
  onChange,
  errors,
  untouched,
  hiddenKeys,
  pre,
  post,
  lookupFetcher,
}: Pick<JsonSchemaFormProps, "schema" | "value" | "onChange"> & {
  errors: JsonSchemaFormProps["errors"];
  /** Nothing has been edited, so a blank required field is not yet a mistake. */
  untouched: boolean;
  hiddenKeys: JsonSchemaFormProps["hiddenKeys"];
  pre: JsonSchemaFormProps["pre"];
  post: JsonSchemaFormProps["post"];
  lookupFetcher: JsonSchemaFormProps["lookupFetcher"];
}) {
  return (
    <div role="tabpanel" aria-label="Form">
      <JsonSchemaForm
        schema={schema}
        value={value}
        onChange={onChange}
        deferRequired={untouched}
        {...(errors ? { errors } : {})}
        {...(hiddenKeys ? { hiddenKeys } : {})}
        {...(pre ? { pre } : {})}
        {...(post ? { post } : {})}
        {...(lookupFetcher ? { lookupFetcher } : {})}
      />
    </div>
  );
}

export function SchemaActionYamlPanel({
  schema,
  editorPath,
  yamlText,
  yamlError,
  yamlValidation,
  onChange,
  onValidationChange,
}: {
  schema: JsonSchemaObject;
  editorPath: string;
  yamlText: string;
  yamlError: string;
  yamlValidation: MonacoValidationState;
  onChange: (value: string) => void;
  onValidationChange: (state: MonacoValidationState) => void;
}) {
  return (
    <div role="tabpanel" aria-label="YAML" className="space-y-2">
      <Suspense
        fallback={
          <div className="h-80 rounded-md border border-input p-3 text-sm text-muted-foreground">
            Loading Monaco editor…
          </div>
        }
      >
        <LazyMonacoSchemaEditor
          language="yaml"
          value={yamlText}
          onChange={onChange}
          path={editorPath}
          schemaUri={`${editorPath}.schema.json`}
          schema={schema}
          onValidationChange={onValidationChange}
        />
      </Suspense>
      <div className="text-xs text-muted-foreground">
        Returning through Form preserves values but discards YAML comments,
        anchors, ordering, and formatting.
      </div>
      {(yamlValidation.status === "invalid" ||
        yamlValidation.status === "unavailable") &&
        yamlValidation.errors.length > 0 && (
          <div className="text-sm text-destructive" role="alert">
            {yamlValidation.errors[0]}
          </div>
        )}
      {yamlValidation.status === "loading" && !yamlError && (
        <div className="text-xs text-muted-foreground">Validating YAML…</div>
      )}
      {yamlError && (
        <div className="text-sm text-destructive" role="alert">
          {yamlError}
        </div>
      )}
    </div>
  );
}
