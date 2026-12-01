import { useCallback, useEffect, useRef, useState, type ComponentProps } from "react";
import type { DataTableFilterSelection } from "../../data/data-table-filter-values";
import type { DataTableFilterLookup } from "../../data/data-table-server-filters";
import { debugCaptureHeaders } from "../../data/debugConsoleSignal";
import { fetchJSON } from "../connections/connectionBrowserModel";
import { profileApiPath } from "../profileApi";
import { lookupProfileSampleFilterValues } from "../query/profileSampleFilterLookup";
import { sampleRequestProfile } from "../query/jsonPathSample";
import type { ProfileColumn } from "../wizard/profileWizardModel";
import type { ProfileWizardDraft } from "../wizard/profileWizardModel";
import { ProfileMappingPreview } from "./profileMappingPreview";

const NO_FILTERS: DataTableFilterSelection = {};

/**
 * The draft's results as the saved profile's page will show them, so the effect
 * of including a field, relabelling it, typing it or hiding it is visible
 * without leaving the editor.
 *
 * The rows are the sample's source rows, not a client-side projection of them:
 * the profile service keeps the sample it took, maps it by id through the
 * draft's columns, so the rows never travel back, and renders the same
 * clicky document it serves the saved profile's results page, which this shows
 * with the same Clicky component — a key_values column is tag pills, a datetime
 * is a timestamp, a duration is a duration. Rows only exist after a sample runs —
 * there is no placeholder data, because a fabricated preview is worse than none.
 *
 * The filter bar offers the filters the draft's columns declare. Filtering is
 * the backend's, so applying one samples again with it; the rows are never
 * filtered in the browser.
 */
type PreviewCallbacks = Pick<
  ComponentProps<typeof ProfileMappingPreview>,
  "onNormalized" | "onSampleExpired" | "onSelectColumn" | "onStatusChange"
>;

export function ProfileEditorPreview({
  columns,
  rows,
  sampleId,
  profile,
  stale = false,
  ...callbacks
}: {
  columns: ProfileColumn[];
  /** The sample's source rows, ahead of the draft's column mapping. */
  rows: Record<string, unknown>[];
  /** The id the service retained those rows under: what the preview maps. */
  sampleId: string | undefined;
  /** The draft being edited: its columns, aliases and filters are what the rows are mapped through. */
  profile: ProfileWizardDraft;
  stale?: boolean;
} & PreviewCallbacks) {
  const { onNormalized, ...tableCallbacks } = callbacks;
  if (stale)
    return (
      <p role="status">
        Source or query settings changed. Run a new sample to refresh the
        mapping preview.
      </p>
    );
  if (profile.render === "traces")
    return (
      <ProfileMappingPreview
        profile={profile}
        sampleId={sampleId}
        {...tableCallbacks}
        {...(onNormalized ? { onNormalized } : {})}
      />
    );

  const included = columns.some((column) => !column.hidden);
  if (rows.length === 0 || !included) {
    return (
      <p className="grid h-full place-items-center px-6 text-center text-xs text-muted-foreground">
        {included ? "Run a sample in Query to preview rows." : "No columns included yet."}
      </p>
    );
  }
  return <FilterableTablePreview profile={profile} sampleId={sampleId} {...tableCallbacks} />;
}

function FilterableTablePreview({
  profile,
  sampleId,
  onSampleExpired,
  ...callbacks
}: {
  profile: ProfileWizardDraft;
  sampleId: string | undefined;
} & Omit<PreviewCallbacks, "onNormalized">) {
  const [selection, setSelection] = useState(NO_FILTERS);
  const filtered = useFilteredSample({ profile, selection });
  // A new sample starts from no filters: the filtered sample belongs to the old one.
  useEffect(() => setSelection(NO_FILTERS), [sampleId]);
  // An expired filtered sample is the filter's to take again; the unfiltered
  // one is the editor's.
  const expired = filtered.sampleId ? filtered.refresh : onSampleExpired;

  const lookupValues = useCallback<DataTableFilterLookup>(
    (request) =>
      lookupProfileSampleFilterValues({
        draft: profile,
        params: {},
        filterColumns: profile.columns ?? [],
        request: { ...request, filters: selection },
      }),
    [profile, selection],
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {filtered.error ? (
        <p role="alert" className="shrink-0 px-3 py-1 text-xs text-destructive">
          Cannot apply the filter to the sample: {filtered.error}. The rows below
          are from before this filter.
        </p>
      ) : null}
      <ProfileMappingPreview
        profile={profile}
        sampleId={filtered.sampleId ?? sampleId}
        stale={Boolean(filtered.error)}
        filters={{ selection, onChange: setSelection, lookupValues }}
        {...callbacks}
        {...(expired ? { onSampleExpired: expired } : {})}
      />
    </div>
  );
}

type FilteredSample = { sampleId: string | null; error: string };

/**
 * The retained sample for a draft with `selection` applied by the backend, or
 * a null id while nothing is selected (the unfiltered sample stands). A failed
 * filter keeps the sample it had, so the preview can still offer the filter bar
 * that changes it.
 */
function useFilteredSample({
  profile,
  selection,
}: {
  profile: ProfileWizardDraft;
  selection: DataTableFilterSelection;
}): FilteredSample & { refresh: () => void } {
  const [state, setState] = useState<FilteredSample>({ sampleId: null, error: "" });
  const [attempt, setAttempt] = useState(0);
  const refresh = useCallback(() => setAttempt((count) => count + 1), []);
  const active = Object.keys(selection).length > 0;
  const selectionKey = JSON.stringify(selection);
  // The draft's columns are edited without sampling again: only a changed
  // selection queries the backend, with the draft as it stands then.
  const draft = useRef(profile);
  draft.current = profile;

  useEffect(() => {
    if (!active) {
      setState({ sampleId: null, error: "" });
      return;
    }
    const failed = (error: string) => setState((previous) => ({ ...previous, error }));
    const sampled = sampleRequestProfile(draft.current);
    if (!sampled) {
      failed("the draft has no provider to sample");
      return;
    }
    let current = true;
    setState((previous) => ({ ...previous, error: "" }));
    fetchJSON<{ sampleId?: string }>(profileApiPath("profile/sample"), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...debugCaptureHeaders() },
      body: JSON.stringify({
        profile: sampled,
        params: {},
        previewProcessors: true,
        // The sample request leaves the draft's columns out, so the columns that
        // bind each filter key to a field travel beside the selection.
        filterColumns: draft.current.columns ?? [],
        filters: JSON.parse(selectionKey) as DataTableFilterSelection,
      }),
    }).then(
      (response) => {
        if (!current) return;
        if (!response.sampleId) return failed("the sample response is missing sampleId");
        setState({ sampleId: response.sampleId, error: "" });
      },
      (error: unknown) => {
        if (current) failed(error instanceof Error ? error.message : String(error));
      },
    );
    return () => {
      current = false;
    };
  }, [active, selectionKey, attempt]);

  return { ...state, refresh };
}
