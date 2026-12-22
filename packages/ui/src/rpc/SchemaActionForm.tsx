import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { Button } from "../components/button";
import { SplitButton } from "../components/SplitButton";
import { Tabs } from "../layout/Tabs";
import Ajv, { type ErrorObject } from "ajv/dist/2020.js";
import { SchemaActionFields, SchemaActionYamlPanel } from "./SchemaActionPanels";
import { applySchemaDefaults } from "../components/json-schema-form-defaults";
import { rehydrateRefs } from "../components/json-schema-form-refs";
import type {
  JsonSchemaObject,
  PreExtension,
  PostExtension,
} from "../components/json-schema-form-types";
import { useOperationLookupFetcher } from "./operationLookupFetcher";
import { collectionPath } from "./schemaActionPath";
import { useSchemaActionSubmission } from "./use-schema-action-submission";
import type { ExecutionResponse, ResolvedOperation } from "./types";
import type { OperationsApiClient } from "./useOperations";
import type { MonacoValidationState } from "../monaco/types";

let schemaActionEditorSequence = 0;

// FormActionContext is handed to a footerActions renderer so a host app can add
// form-level actions (e.g. a connection "Test" button) that operate on the live
// form value.
export type FormActionContext = {
  value: Record<string, unknown>;
  action: ResolvedOperation;
  canSubmit: boolean;
};

// FormActionsRenderer renders extra action buttons in the form footer, left of
// the Save button. Returns null/undefined to add none.
export type FormActionsRenderer = (ctx: FormActionContext) => ReactNode;

export type SchemaActionFormSlots = {
  body: ReactNode;
  footer?: ReactNode;
  dirty?: boolean;
  // The live form value and its setter, once the schema form is showing, so a
  // host layout can place controls over it (e.g. a dialog-header picker).
  value?: Record<string, unknown>;
  onValueChange?: (next: Record<string, unknown>) => void;
};

export type SchemaActionFormProps = {
  client: OperationsApiClient;
  // The create (POST) or update (PUT) operation this form submits to.
  action: ResolvedOperation;
  // Values used to resolve path parameters (e.g. { id } when editing a row).
  lockedValues?: Record<string, string>;
  // Pre-filled form value (the existing entity when editing).
  initialValue?: Record<string, unknown>;
  submitLabel?: string;
  onSuccess?: (response: ExecutionResponse) => void;
  // Custom JsonSchemaForm field extensions (e.g. a SecretKeySelector widget keyed
  // on an `x-clicky-component` hint). Forwarded verbatim to the rendered form.
  formPre?: PreExtension[];
  formPost?: PostExtension[];
  // Optional extra footer actions (e.g. a connection "Test" split-button) that
  // operate on the current form value, rendered left of the Save button.
  footerActions?: FormActionsRenderer;
  // Optional host layout. Dialog consumers use this to place footer controls in
  // the modal's pinned footer while standalone consumers retain the inline
  // layout below.
  renderLayout?: (slots: SchemaActionFormSlots) => ReactNode;
  // Property keys the form omits from rendering; their values still submit.
  hiddenKeys?: string[];
  // Returns why the current value must not be submitted (shown under the form,
  // Save disabled), or undefined when it may be.
  submitBlocker?: (value: Record<string, unknown>) => string | undefined;
  // Rendered when the resource exposes no JSON Schema (or schema forms are not
  // applicable to this action) — the existing parameter form.
  fallback: ReactNode;
};

// SchemaActionForm renders a JSON-Schema-driven create/edit form for resources
// that expose a schema via content negotiation (connections, profiles). It falls
// back to the parameter form for everything else. Submission sends the full
// nested form value as JSON (client.submitForm), so nested objects/arrays survive.
export function SchemaActionForm({
  client,
  action,
  lockedValues,
  initialValue,
  submitLabel = "Save",
  onSuccess,
  formPre,
  formPost,
  footerActions,
  renderLayout,
  hiddenKeys,
  submitBlocker,
  fallback,
}: SchemaActionFormProps) {
  const method = action.method.toUpperCase();
  const canSchemaForm = Boolean(
    client.getSchema && client.submitForm && isMutation(method),
  );
  const schemaPath = collectionPath(action.path);

  const lookupFetcher = useOperationLookupFetcher(client);

  const schemaQuery = useQuery<JsonSchemaObject | null>({
    queryKey: ["entity-schema", schemaPath],
    // react-query forbids undefined query data; normalize "no schema" to null.
    queryFn: async () => (await client.getSchema!(schemaPath)) ?? null,
    enabled: canSchemaForm,
    staleTime: 5 * 60 * 1000,
    retry: 0,
  });

  const {
    value,
    setValue,
    view,
    changeView,
    yamlText,
    yamlError,
    yamlValidation,
    changeYaml,
    setYamlValidation,
    editorPath,
  } = useSchemaActionDraft(initialValue);
  const { target, formSchema, validForm, formErrors, dirty } =
    useSchemaActionValidation({
      schema: schemaQuery.data,
      initialValue,
      value,
      view,
      yamlText,
    });
  const blocked = submitBlocker?.(value);
  const canSubmit =
    validForm &&
    !blocked &&
    !yamlError &&
    (view !== "yaml" || yamlValidation.status === "valid");
  const { handleSubmit, isSubmitting, error, setError } =
    useSchemaActionSubmission({
      client,
      action,
      lockedValues,
      onSuccess,
      method,
      value,
      target,
      canSubmit,
    });

  function renderSlots(slots: SchemaActionFormSlots) {
    if (renderLayout) return renderLayout({ ...slots, dirty });
    return (
      <div className="space-y-4">
        {slots.body}
        {slots.footer}
      </div>
    );
  }

  if (!canSchemaForm) return <>{renderSlots({ body: fallback })}</>;
  if (schemaQuery.isLoading) {
    return (
      <>
        {renderSlots({
          body: (
            <div className="text-sm text-muted-foreground">Loading form…</div>
          ),
        })}
      </>
    );
  }
  const schema = schemaQuery.data;
  if (!schema) return <>{renderSlots({ body: fallback })}</>;

  const body = (
    <div className="space-y-4">
      <Tabs
        tabs={[
          { id: "form", label: "Form" },
          { id: "yaml", label: "YAML" },
        ]}
        value={view}
        onChange={changeView}
      />
      {view === "form" ? (
        <SchemaActionFields
          schema={formSchema ?? schema}
          value={value}
          onChange={setValue}
          errors={formErrors}
          untouched={!dirty}
          hiddenKeys={hiddenKeys}
          pre={formPre}
          post={formPost}
          lookupFetcher={lookupFetcher}
        />
      ) : (
        <SchemaActionYamlPanel
          schema={schema}
          editorPath={editorPath}
          yamlText={yamlText}
          yamlError={yamlError}
          yamlValidation={yamlValidation}
          onChange={(text) => {
            setError("");
            changeYaml(text);
          }}
          onValidationChange={setYamlValidation}
        />
      )}
      {blocked && <p className="text-xs text-destructive">{blocked}</p>}
      {error && (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </div>
      )}
    </div>
  );
  const footer = (
    <SchemaActionFooter
      action={action}
      canSubmit={canSubmit}
      footerActions={footerActions}
      handleSubmit={handleSubmit}
      isSubmitting={isSubmitting}
      setValue={setValue}
      submitLabel={submitLabel}
      target={target}
      value={value}
    />
  );
  return (
    <>
      {renderSlots({
        body,
        footer,
        value,
        ...(view === "form" ? { onValueChange: setValue } : {}),
      })}
    </>
  );
}

function useSchemaActionDraft(
  initialValue: SchemaActionFormProps["initialValue"],
) {
  const [value, setValue] = useState<Record<string, unknown>>(
    initialValue ?? {},
  );
  const [view, setView] = useState<"form" | "yaml">("form");
  const [yamlText, setYamlText] = useState(() =>
    stringifyYaml(initialValue ?? {}),
  );
  const [yamlError, setYamlError] = useState("");
  const [yamlValidation, setYamlValidation] = useState<MonacoValidationState>({
    status: "valid",
    errors: [],
  });

  // Monaco keys models by path. A React useId can be reused after one dialog
  // unmounts and another occupies the same tree position, briefly exposing the
  // previous dialog's retained model during deferred StrictMode-safe cleanup.
  const [editorId] = useState(() => ++schemaActionEditorSequence);
  const editorPath = `file:///clicky-schema-action-${editorId}.yaml`;

  function changeView(next: string) {
    if (next !== "form" && next !== "yaml") return;
    if (next === "form") {
      // Form mode uses the last successfully parsed object, so an invalid YAML
      // draft should not trap the user in the editor or keep form actions disabled.
      setYamlError("");
    }
    if (next === "yaml") {
      setYamlText(stringifyYaml(value));
      setYamlError("");
      setYamlValidation({ status: "loading", errors: [] });
    }
    setView(next);
  }

  function changeYaml(next: string) {
    setYamlText(next);
    try {
      const parsed = next.trim() ? parseYaml(next) : {};
      if (!isRecord(parsed))
        throw new Error("The YAML document must contain an object.");
      setValue(parsed);
      setYamlError("");
      setYamlValidation({ status: "loading", errors: [] });
    } catch (err) {
      setYamlError(err instanceof Error ? err.message : String(err));
    }
  }

  return {
    value,
    setValue,
    view,
    changeView,
    yamlText,
    yamlError,
    yamlValidation,
    changeYaml,
    setYamlValidation,
    editorPath,
  };
}

function useSchemaActionValidation({
  schema,
  initialValue,
  value,
  view,
  yamlText,
}: {
  schema: JsonSchemaObject | null | undefined;
  initialValue: SchemaActionFormProps["initialValue"];
  value: Record<string, unknown>;
  view: "form" | "yaml";
  yamlText: string;
}) {
  const validate = useMemo(
    () =>
      schema
        ? new Ajv({
            strict: false,
            allErrors: true,
            verbose: true,
            validateFormats: false,
          }).compile(schema)
        : undefined,
    [schema],
  );
  // A property marked x-clicky-submit-target (e.g. a connection's storage layer)
  // says where the entity is saved rather than what it is, so it is chosen from
  // the save split button instead of being edited as a form field.
  const target = schema ? submitTarget(schema, value) : undefined;
  const targetName = target?.name;
  const formSchema = useMemo(
    () => (schema && targetName ? withoutProperty(schema, targetName) : schema),
    [schema, targetName],
  );
  const validForm =
    validate?.(target ? { ...value, [target.name]: target.current } : value) ??
    true;
  // The baseline takes the defaults of the schema the form edits, the same ones
  // JsonSchemaForm writes into the draft on mount; a submit target's default is
  // applied at save time and never enters the draft, so it is no edit.
  const baseline = useMemo(
    () =>
      formSchema
        ? applySchemaDefaults(rehydrateRefs(formSchema), initialValue ?? {})
        : (initialValue ?? {}),
    [formSchema, initialValue],
  );
  const dirty =
    JSON.stringify(value) !== JSON.stringify(baseline) ||
    (view === "yaml" && yamlText !== stringifyYaml(value));
  const formErrors = visibleSchemaErrors(validate?.errors, dirty);
  return { target, formSchema, validForm, formErrors, dirty };
}

function SchemaActionFooter({
  action,
  canSubmit,
  footerActions,
  handleSubmit,
  isSubmitting,
  setValue,
  submitLabel,
  target,
  value,
}: {
  action: ResolvedOperation;
  canSubmit: boolean;
  footerActions: SchemaActionFormProps["footerActions"];
  handleSubmit: (overrides?: Record<string, unknown>) => Promise<void>;
  isSubmitting: boolean;
  setValue: React.Dispatch<React.SetStateAction<Record<string, unknown>>>;
  submitLabel: string;
  target: SubmitTarget | undefined;
  value: Record<string, unknown>;
}) {
  return (
    <div className="flex items-center justify-end gap-2">
      {footerActions?.({ value, action, canSubmit })}
      {target ? (
        // The split button chooses where the form saves, so it reads as a save
        // regardless of the action's own label: Save keeps the current target,
        // the menu offers "Save to" each of the others.
        <SplitButton
          label={isSubmitting ? "Saving…" : "Save"}
          onClick={() => void handleSubmit()}
          disabled={isSubmitting || !canSubmit}
          title="Choose where to save"
          items={target.choices
            .filter((choice) => choice !== target.current)
            .map((choice) => ({
              label: `Save to ${target.label(choice)}`,
              onSelect: () => {
                setValue((draft) => ({ ...draft, [target.name]: choice }));
                void handleSubmit({ [target.name]: choice });
              },
            }))}
        />
      ) : (
        <Button
          type="button"
          onClick={() => void handleSubmit()}
          disabled={isSubmitting || !canSubmit}
        >
          {isSubmitting ? "Saving…" : submitLabel}
        </Button>
      )}
    </div>
  );
}

function visibleSchemaErrors(
  errors: ErrorObject[] | null | undefined,
  dirty: boolean,
) {
  // A blank required field on an untouched form is still to be filled in, not a
  // mistake, so missing-field errors wait for the first edit; an invalid value
  // (e.g. a stored entity that no longer validates) is shown at once. Save stays
  // disabled either way. A field required by both the base schema and the
  // selected variant fails both, but is reported once.
  return uniqueBy(
    (errors ?? [])
      .filter((e) => e.keyword !== "if" && (dirty || e.keyword !== "required"))
      .map((e) => ({
        instancePath:
          e.keyword === "required"
            ? `${e.instancePath}/${e.params.missingProperty}`
            : e.instancePath,
        message:
          e.keyword === "required"
            ? "Required"
            : ((e.keyword === "not"
                ? (e.schema as { description?: string }).description
                : undefined) ??
              e.message ??
              "Invalid value"),
      })),
    (e) => `${e.instancePath}\u0000${e.message}`,
  );
}

type SubmitTarget = {
  name: string;
  choices: string[];
  current: string;
  label: (choice: string) => string;
};

function submitTarget(
  schema: JsonSchemaObject,
  value: Record<string, unknown>,
): SubmitTarget | undefined {
  const marked = Object.entries(schema.properties ?? {}).filter(
    ([, property]) =>
      isRecord(property) && property["x-clicky-submit-target"] === true,
  );
  if (marked.length === 0) return undefined;
  if (marked.length > 1) {
    throw new Error(
      `schema marks ${marked.map(([name]) => name).join(", ")} as x-clicky-submit-target; only one property may choose where a form saves`,
    );
  }
  const [name, property] = marked[0] as [string, Record<string, unknown>];
  const choices = Array.isArray(property.enum) ? property.enum.map(String) : [];
  if (choices.length === 0) {
    throw new Error(
      `x-clicky-submit-target property ${name} must declare an enum of choices`,
    );
  }
  const labels = isRecord(property["x-enum-labels"])
    ? property["x-enum-labels"]
    : {};
  const chosen = value[name] ?? property.default ?? choices[0];
  return {
    name,
    choices,
    current: String(chosen),
    label: (choice) => String(labels[choice] ?? choice),
  };
}

function withoutProperty(
  schema: JsonSchemaObject,
  name: string,
): JsonSchemaObject {
  const { [name]: _removed, ...properties } = schema.properties ?? {};
  return {
    ...schema,
    properties,
    ...(Array.isArray(schema.required)
      ? { required: schema.required.filter((field) => field !== name) }
      : {}),
  };
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  return [...new Map(items.map((item) => [key(item), item])).values()];
}

function isMutation(method: string): boolean {
  return method === "POST" || method === "PUT" || method === "PATCH";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}
