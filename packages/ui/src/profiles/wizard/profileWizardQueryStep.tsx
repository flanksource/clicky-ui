import { debugCaptureHeaders } from "../../data/debugConsoleSignal";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  fetchJSON,
  mergeProviderOptions,
  queryBrowserOptionsSchema,
} from "../connections/connectionBrowserModel";
import { ConnectionQueryWorkspace } from "../connections/connectionQueryWorkspace";
import { useProfileInspection } from "./useProfileInspection";
import { profileApiPath } from "../profileApi";
import { profileSamplePayload } from "../query/profileSamplePayload";
import { sampledQuery, type CatalogPreview } from "../query/catalogPreview";
import { withProfileView } from "./profileWizardView";
import { lookupProfileSampleFilterValues } from "../query/profileSampleFilterLookup";
import {
  profileSampleFilterColumns,
  profileSampleQueryResult,
  type ProfileSampleResponse,
} from "../query/profileSampleResult";
import type { EsSearch } from "../elasticsearch/esQueryBuilderModel";
import {
  profileWizardErrorMessage,
  withProfileLimits,
  type ProfileColumn,
  type ProfileWizardDraft,
} from "./profileWizardModel";
import { supportsQueryBuilder } from "../connections/connectionQueryWorkspaceModel";
import {
  defaultParamValues,
  paramRoles,
} from "../elasticsearch/esQueryBuilderForm";

/** What a sample yields: the discovered column shape plus the rows it came
 *  from, so the editor can preview the configured columns against real data. */
export type ProfileSample = {
  mappingInputRows?: Record<string, unknown>[];
  /** The id the service retained mappingInputRows under, for the mapping preview. */
  sampleId?: string;
  columns: ProfileColumn[];
  rows: Record<string, unknown>[];
  sourceDraft: ProfileWizardDraft;
};

type ProfileWizardQueryStepProps = {
  connectionID: string;
  draft: ProfileWizardDraft;
  discovered: ProfileColumn[];
  onDraftChange: (draft: ProfileWizardDraft) => void;
  onSample: (sample: ProfileSample) => void;
  /** The catalog entry last picked, held by a host that unmounts this step so a later sample stays bounded. */
  picked?: RefObject<CatalogPreview | undefined>;
  /** Where the query workspace's Run button renders; omitted keeps it in the query header. */
  runSlot?: HTMLElement | null | undefined;
  /**
   * The option keys the host renders itself (the editor's Source card shows the
   * document format and span fields), so the options form leaves them out.
   */
  omitOptions?: string[];
};

export function ProfileWizardQueryStep({
  connectionID,
  draft,
  discovered,
  onDraftChange,
  onSample,
  picked: hostPicked,
  runSlot,
  omitOptions = [],
}: ProfileWizardQueryStepProps) {
  const providerOptions = useMemo(
    () => ({ ...draft.provider?.options }),
    [draft.provider?.options],
  );
  const [query, setQuery] = useState(draft.query ?? "");
  const [liveOptions, setLiveOptions] = useState(providerOptions);
  const [catalogOptions, setCatalogOptions] = useState<Record<string, unknown>>(
    {},
  );
  const [selectedDatabase, setSelectedDatabase] = useState("");
  const filterColumns = useRef<ProfileColumn[]>([]);
  const ownPicked = useRef<CatalogPreview | undefined>(undefined);
  const picked = hostPicked ?? ownPicked;
  const { baseUrl, descriptor, inspection } = useProfileInspection({
    connectionID,
    providerOptions,
    liveOptions,
    selectedDatabase,
  });

  // The starter query is for a source whose artifact is the query. Where the
  // workspace builds filters instead, the specification is the artifact and a
  // query seeded beside it would be the pair the server rejects.
  const rawArtifact =
    descriptor.data !== undefined && !supportsQueryBuilder(descriptor.data);
  useEffect(() => {
    if (rawArtifact && !query && descriptor.data?.defaultQuery) {
      setQuery(descriptor.data.defaultQuery);
      onDraftChange({ ...draft, query: descriptor.data.defaultQuery });
    }
  }, [descriptor.data?.defaultQuery, draft, onDraftChange, query, rawArtifact]);

  const browserOptions = useMemo(
    () =>
      mergeProviderOptions({
        layers: [
          descriptor.data?.initialOptions,
          providerOptions,
          catalogOptions,
        ],
        database: inspection.sqlDatabase,
        keepTargetKind: true,
      }),
    [
      catalogOptions,
      descriptor.data?.initialOptions,
      inspection.sqlDatabase,
      providerOptions,
    ],
  );
  const effectiveOptions = useCallback(
    (options: Record<string, unknown>) =>
      mergeProviderOptions({
        layers: [providerOptions, catalogOptions, options],
        database: inspection.sqlDatabase,
      }),
    [catalogOptions, inspection.sqlDatabase, providerOptions],
  );

  if (descriptor.isLoading) {
    return <QueryStepMessage>Loading connection browser…</QueryStepMessage>;
  }
  if (descriptor.isError) {
    return (
      <QueryStepMessage error>
        {profileWizardErrorMessage(
          descriptor.error,
          "Unable to load this connection browser",
        )}
      </QueryStepMessage>
    );
  }
  if (!descriptor.data) {
    return (
      <QueryStepMessage>
        This saved connection does not expose a query browser.
      </QueryStepMessage>
    );
  }

  return (
    <div className="flex min-h-[32rem] min-w-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-4 rounded-lg border bg-muted/30 px-4 py-3">
        <div>
          <p className="text-sm font-medium">
            Explore the source, then run a sample
          </p>
          <p className="text-xs text-muted-foreground">
            Sampling discovers fields without saving the profile.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-background px-3 py-1 text-xs font-medium text-muted-foreground">
          {discovered.length
            ? `${discovered.length} fields discovered`
            : "No sample yet"}
        </span>
      </div>
      <ConnectionQueryWorkspace
        id={`profile-wizard:${connectionID}`}
        title="Profile query"
        runSlot={runSlot}
        descriptor={descriptor.data}
        inspection={inspection}
        onDatabaseChange={setSelectedDatabase}
        query={query}
        options={browserOptions}
        optionsSchema={queryBrowserOptionsSchema(
          descriptor.data,
          { omitKeys: omitOptions },
        )}
        search={providerOptions.search as EsSearch | undefined}
        onSearchChange={(transition) => {
          // Built from the merged options so a delete actually removes the key
          // rather than being reinstated by a lower layer on the next merge.
          const options = effectiveOptions(liveOptions);
          if (transition.search) options.search = transition.search;
          else delete options.search;
          setQuery(transition.query);
          onDraftChange({
            ...draft,
            query: transition.query,
            provider: { ...draft.provider, options },
          });
        }}
        params={draft.params ?? []}
        onParamMappingChange={(edit) => {
          const options = effectiveOptions(liveOptions);
          options.search = edit.search;
          setQuery("");
          onDraftChange({
            ...draft,
            query: "",
            params: edit.params,
            provider: { ...draft.provider, options },
          });
        }}
        paramValues={defaultParamValues(draft.params)}
        paramRoles={paramRoles(draft.params)}
        {...(draft.limits ? { limits: draft.limits } : {})}
        onLimitsChange={(limits) =>
          onDraftChange(withProfileLimits(draft, limits))
        }
        compileBaseUrl={baseUrl}
        className="min-h-0 flex-1"
        onQueryChange={(nextQuery) => {
          setQuery(nextQuery);
          onDraftChange({ ...draft, query: nextQuery });
        }}
        onOptionsChange={(options) => {
          setLiveOptions(options);
          onDraftChange({
            ...draft,
            provider: {
              ...draft.provider,
              options: effectiveOptions(options),
            },
          });
        }}
        onCatalogSelect={(node) => {
          const nextQuery = node.profileQuery ?? node.query ?? query;
          picked.current = node;
          const nextOptions = node.options ?? {};
          setQuery(nextQuery);
          setCatalogOptions(nextOptions);
          setLiveOptions({ ...browserOptions, ...nextOptions });
          onDraftChange({
            ...draft,
            query: nextQuery,
            provider: {
              ...draft.provider,
              options: effectiveOptions({ ...browserOptions, ...nextOptions }),
            },
          });
        }}
        lookupFilterValues={(request) =>
          lookupProfileSampleFilterValues({
            draft: {
              ...withProfileView(draft, "table"),
              query: sampledQuery(request.query, picked.current),
              provider: {
                ...draft.provider,
                options: effectiveOptions(request.options),
              },
            },
            params: defaultParamValues(draft.params),
            filterColumns: filterColumns.current,
            request,
          })
        }
        execute={async (request) => {
          const nextDraft = {
            ...draft,
            query: request.query,
            provider: {
              ...draft.provider,
              options: effectiveOptions(request.options),
            },
          };
          onDraftChange(nextDraft);
          const result = await fetchJSON<ProfileSampleResponse>(
            profileApiPath("profile/sample"),
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...debugCaptureHeaders(),
              },
              body: JSON.stringify(
                profileSamplePayload({
                  // The chosen view's window and span mapping are bound to the
                  // last sample's columns, which this one is here to discover.
                  draft: {
                    ...withProfileView(nextDraft, "table"),
                    query: sampledQuery(request.query, picked.current),
                  },
                  request,
                  params: defaultParamValues(nextDraft.params),
                  filterColumns: filterColumns.current,
                }),
              ),
            },
          );
          filterColumns.current = profileSampleFilterColumns(result);
          onSample({
            mappingInputRows: result.mappingInputRows,
            sampleId: result.sampleId,
            columns: result.columns ?? [],
            rows: result.rows ?? [],
            sourceDraft: nextDraft,
          });
          return profileSampleQueryResult(result);
        }}
      />
    </div>
  );
}

function QueryStepMessage({
  children,
  error = false,
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <div
      className={`grid min-h-96 flex-1 place-items-center rounded-xl border border-dashed p-8 text-sm ${error ? "border-destructive/40 text-destructive" : "text-muted-foreground"}`}
    >
      {children}
    </div>
  );
}
