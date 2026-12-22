import { JsonSchemaForm } from "../../components/JsonSchemaForm";
import { ProfileCanonicalQuery } from "./profileCanonicalQuery";
import { convertToCanonical } from "./profileCanonicalTranslate";
import { sourceFieldNames, unwrapPreviews } from "./profileSourceExtensions";
import type { JsonSchemaObject } from "../../components/json-schema-form-types";
import type {
  FormLayout,
  LookupFetcher,
  PostExtension,
  PreExtension,
} from "../../components/json-schema-form-types";
import { Icon } from "../../data/Icon";
import { useState, type ReactNode, type RefObject } from "react";
import type { QueryBrowserCompletionField } from "../../data/query-browser/QueryBrowser.completion";
import {
  applyProviderSourceEdit,
  mergeProfileProjection,
  profileSchemaProjection,
  providerOptionsSchema,
  providerSourceSchema,
} from "./profileEditorModel";
import { profileFormExtensions } from "../profileApi";
import type { CatalogPreview } from "../query/catalogPreview";
import {
  ProfileWizardQueryStep,
  type ProfileSample,
} from "../wizard/profileWizardQueryStep";
import {
  profileConnectionID,
  type ProfileColumn,
  type ProfileWizardDraft,
} from "../wizard/profileWizardModel";

const inputClassName =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15";

export function ProfileGeneralSection({ draft, onChange }: EditorSectionProps) {
  return (
    <SectionCard
      title="Profile identity"
      description="Name the profile and choose its default presentation. Renaming updates dependent imports when you save."
    >
      <div className="grid gap-5 @xl:grid-cols-2">
        <EditorField label="Profile name" required>
          <input
            value={draft.profile ?? ""}
            className={inputClassName}
            onChange={(event) =>
              onChange({ ...draft, profile: event.target.value })
            }
          />
        </EditorField>
        <EditorField label="Namespace">
          <input
            value={draft.namespace ?? ""}
            className={inputClassName}
            placeholder="Default namespace"
            onChange={(event) =>
              onChange({ ...draft, namespace: event.target.value })
            }
          />
        </EditorField>
        <EditorField label="Render mode">
          <select
            value={typeof draft.render === "string" ? draft.render : ""}
            className={inputClassName}
            onChange={(event) =>
              onChange({ ...draft, render: event.target.value || undefined })
            }
          >
            <option value="">Table (default)</option>
            <option value="table">Table</option>
            <option value="logs">Logs</option>
            <option value="traces">Traces</option>
          </select>
        </EditorField>
        <EditorField label="Icon">
          <div className="flex items-center gap-2">
            <input
              value={typeof draft.icon === "string" ? draft.icon : ""}
              className={inputClassName}
              // Empty is the norm: the provider type already supplies a mark.
              // This is for the profile whose subject is not its backend.
              placeholder="Provider default"
              onChange={(event) =>
                onChange({ ...draft, icon: event.target.value || undefined })
              }
            />
            {typeof draft.icon === "string" && draft.icon !== "" ? (
              // Shows what the name actually resolves to — an unresolvable name
              // renders nothing anywhere, which is invisible without a preview.
              <Icon name={draft.icon} className="size-5 shrink-0" />
            ) : null}
          </div>
        </EditorField>
      </div>
    </SectionCard>
  );
}

/**
 * The Source card: provider type, saved connection and the options describing
 * the documents the provider reads. One flat form, so the labels share a grid.
 * It sits in General — which provider a profile reads is part of what it is —
 * ahead of the options that shape its output.
 */
export function ProfileSourceCard({
  draft,
  lookupFetcher,
  indexFields,
  sampleRows,
  onChange,
}: EditorSectionProps & {
  lookupFetcher?: LookupFetcher;
  /** The index's mapped fields (with types), empty until a connection and index are chosen. */
  indexFields: QueryBrowserCompletionField[];
  /** The documents the latest sample read, for the field pickers and previews. */
  sampleRows: Record<string, unknown>[];
}) {
  const providerType = draft.provider?.type ?? "";
  const inlineConnectionSchema = providerOptionsSchema(providerType, "connection");
  const inlineKeys = Object.keys(inlineConnectionSchema.properties ?? {});
  const configured = profileFormExtensions();
  // The source form is flat — type, connection and the inline options share one
  // grid — so each field's path is relocated to where it lives in the draft.
  const sourceExtensions = draftRootedExtensions({
    draft,
    onChange,
    locate: (path) =>
      path === "/type" || path === "/connection"
        ? `/provider${path}`
        : `/provider/options${path}`,
    pre: [...configured.pre, sourceFieldNames({ indexFields, rows: sampleRows })],
    post: [...configured.post, unwrapPreviews(draft)],
  });
  return (
    <SectionCard
      title="Source"
      description="Select the provider and saved connection. Connection credentials remain server-side."
    >
      <JsonSchemaForm
        idPrefix="profile-source"
        inline
        schema={providerSourceSchema(inlineConnectionSchema)}
        value={{
          ...Object.fromEntries(
            inlineKeys.flatMap((key) =>
              draft.provider?.options && key in draft.provider.options
                ? [[key, draft.provider.options[key]]]
                : [],
            ),
          ),
          type: providerType,
          connection: draft.provider?.connection ?? "",
          // Read by the connection picker's scope (provider.type), not rendered.
          provider: draft.provider ?? {},
        }}
        onChange={(next) =>
          onChange(applyProviderSourceEdit({ draft, next, inlineKeys }))
        }
        showPreferencesMenu={false}
        pre={sourceExtensions.pre}
        post={sourceExtensions.post}
        {...(lookupFetcher ? { lookupFetcher } : {})}
      />
      {providerType === "opensearch" || providerType === "opentelemetry" ? (
        <CanonicalConditionsHelp draft={draft} onChange={onChange} />
      ) : null}
    </SectionCard>
  );
}

/**
 * Help under the source's field mappings: what canonical conditions are, and the
 * action that switches the profile to them. It is the only place the action
 * lives, so it keeps the behaviour the standalone card's button had.
 */
function CanonicalConditionsHelp({ draft, onChange }: EditorSectionProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const convert = async () => {
    setBusy(true);
    setError("");
    try {
      onChange(await convertToCanonical(draft));
    } catch (failure) {
      setError(String(failure));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="mt-4 space-y-1.5 border-t pt-3 text-xs text-muted-foreground">
      <p>
        Conditions written against canonical fields (trace_id, service, …) stay
        with the profile; each connection resolves them to its own index fields
        and units.
        {draft.search ? (
          <> This profile uses canonical conditions.</>
        ) : (
          <>
            {" "}
            <button
              type="button"
              disabled={busy}
              className="font-medium text-primary underline-offset-2 hover:underline disabled:opacity-50"
              onClick={() => void convert()}
            >
              {busy ? "Resolving layout…" : "Use canonical conditions"}
            </button>
          </>
        )}
      </p>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** What remains of Source & Query once the source moved to General: the query workspace, canonical conditions and the sample. */
export function ProfileQuerySection({
  draft,
  discovered,
  sampleStale,
  picked,
  runSlot,
  onChange,
  onSample,
}: EditorSectionProps & {
  /** The catalog entry last picked, held by the editor across section changes. */
  picked?: RefObject<CatalogPreview | undefined>;
  discovered: ProfileColumn[];
  sampleStale: boolean;
  /** Where the query workspace renders Run; see QueryBrowserProps.runSlot. */
  runSlot?: HTMLElement | null | undefined;
  onSample: (sample: ProfileSample) => void;
}) {
  const connectionID = profileConnectionID(draft.provider?.connection ?? "");
  const providerType = draft.provider?.type ?? "";
  const configured = profileFormExtensions();
  const optionExtensions = draftRootedExtensions({
    draft,
    onChange,
    locate: (path) => `/provider/options${path}`,
    ...configured,
  });
  return (
    <div className="grid h-full min-h-0 min-w-0 grid-cols-1 gap-4">
      {sampleStale ? (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning-foreground">
          Source or query settings changed after the latest sample. You can
          save, but sampling again will verify the current field shape.
        </p>
      ) : null}
      {providerType === "opensearch" || providerType === "opentelemetry" ? (
        <ProfileCanonicalQuery draft={draft} onChange={onChange} onSample={onSample} />
      ) : null}
      {draft.search ? null : connectionID ? (
        <ProfileWizardQueryStep
          key={connectionID}
          connectionID={connectionID}
          draft={draft}
          discovered={discovered}
          {...(picked ? { picked } : {})}
          runSlot={runSlot}
          omitOptions={Object.keys(providerOptionsSchema(providerType, "connection").properties ?? {})}
          onDraftChange={onChange}
          onSample={onSample}
        />
      ) : (
        <SectionCard
          title="Query and provider options"
          description="Inline sources use the provider schema for options while keeping the query workspace explicit."
        >
          <EditorField label="Query">
            <textarea
              rows={10}
              value={draft.query ?? ""}
              className={`${inputClassName} resize-y font-mono text-xs`}
              onChange={(event) =>
                onChange({ ...draft, query: event.target.value })
              }
            />
          </EditorField>
          <div className="mt-5">
            {/* The provider option schemas carry host widgets of their own —
                secret and workload-url selectors, the structured search builder —
                so this form needs the host's extensions as much as the sections
                built from the profile schema do. */}
            <JsonSchemaForm
              idPrefix="profile-provider-options"
              schema={providerOptionsSchema(providerType, "query")}
              value={draft.provider?.options ?? {}}
              onChange={(options) =>
                onChange({
                  ...draft,
                  provider: { ...draft.provider, options },
                })
              }
              showPreferencesMenu={false}
              pre={optionExtensions.pre}
              post={optionExtensions.post}
            />
          </div>
        </SectionCard>
      )}
    </div>
  );
}

export function ProfileSchemaSection({
  schema,
  draft,
  keys,
  title,
  description,
  idPrefix,
  layout,
  lookupFetcher,
  pre,
  post,
  onChange,
}: EditorSectionProps & {
  keys: string[];
  schema?: JsonSchemaObject;
  title: string;
  description: string;
  idPrefix: string;
  // Presentation is the call site's, not this component's — profile schema
  // sections can choose a dense layout or keep the plain stacked defaults.
  layout?: FormLayout;
  // JsonSchemaForm always installs its own lookup provider, so an outer one is
  // shadowed rather than inherited: without this, x-clicky-lookup fields (the
  // imports and reconcile.dest profile pickers) render with no options at all.
  lookupFetcher?: LookupFetcher;
  // Overrides the host's configured extensions for this section only. Passing an
  // empty array is meaningful — it renders the built-in controls — so these are
  // distinguished by being undefined, not by being empty.
  pre?: PreExtension[];
  post?: PostExtension[];
}) {
  const configured = profileFormExtensions();
  const extensions = draftRootedExtensions({
    draft,
    onChange,
    locate: (path) => path,
    pre: pre ?? configured.pre,
    post: post ?? configured.post,
  });
  return (
    <SectionCard title={title} description={description}>
      <JsonSchemaForm
        idPrefix={idPrefix}
        schema={schema ?? profileSchemaProjection(keys)}
        value={Object.fromEntries(
          keys.flatMap((key) =>
            Object.prototype.hasOwnProperty.call(draft, key)
              ? [[key, draft[key]]]
              : [],
          ),
        )}
        onChange={(next) => onChange(mergeProfileProjection(draft, keys, next))}
        showPreferencesMenu={false}
        pre={extensions.pre}
        post={extensions.post}
        {...(layout ? { layout } : {})}
        {...(lookupFetcher ? { lookupFetcher } : {})}
      />
    </SectionCard>
  );
}

/**
 * Host widgets read and write the whole profile — the query builder takes its
 * parameter list from draft.params — but a section form only holds a slice of
 * it. This re-roots the extension context at the draft, with `locate` mapping a
 * field's path within the form to its path in the draft so a widget's
 * instancePath still addresses its own field.
 */
function draftRootedExtensions({
  draft,
  onChange,
  locate,
  pre,
  post,
}: EditorSectionProps & {
  locate: (formPath: string) => string;
  pre: PreExtension[];
  post: PostExtension[];
}): { pre: PreExtension[]; post: PostExtension[] } {
  const root = { rootValue: draft, onRootChange: onChange };
  return {
    pre: pre.map((extension) => (field, context) =>
      extension(field, { ...context, ...root }),
    ),
    post: post.map((extension) => (field, nodes, context) =>
      extension(field, nodes, {
        ...context,
        ...root,
        ...(context?.instancePath !== undefined
          ? { instancePath: locate(context.instancePath) }
          : {}),
      }),
    ),
  };
}

type EditorSectionProps = {
  draft: ProfileWizardDraft;
  onChange: (draft: ProfileWizardDraft) => void;
};

function SectionCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mb-5 mt-1 text-sm text-muted-foreground">{description}</p>
      {children}
    </section>
  );
}

function EditorField({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      <span>
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </span>
      {children}
    </label>
  );
}
