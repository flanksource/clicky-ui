import { useCallback, useEffect, useRef, useState } from "react";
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
 * the profile service maps them through the draft's columns and renders the same
 * clicky document it serves the saved profile's results page, which this shows
 * with the same Clicky component — a key_values column is tag pills, a datetime
 * is a timestamp, a duration is a duration. Rows only exist after a sample runs —
 * there is no placeholder data, because a fabricated preview is worse than none.
 *
 * The filter bar offers the filters the draft's columns declare. Filtering is
 * the backend's, so applying one samples again with it; the rows are never
 * filtered in the browser.
 */
export function ProfileEditorPreview({
  columns,
  rows,
  profile,
  stale = false,
  onNormalized,
}: {
  columns: ProfileColumn[];
  /** The sample's source rows, ahead of the draft's column mapping. */
  rows: Record<string, unknown>[];
  /** The draft being edited: its columns, aliases and filters are what the rows are mapped through. */
  profile: ProfileWizardDraft;
  stale?: boolean;
  /** Receives the span-normalised rows and columns of a traces profile. */
  onNormalized?: (rows: Record<string, unknown>[], columns: ProfileColumn[]) => void;
}) {
  if (stale)
    return (
      <p role="status">
        Source or query settings changed. Run a new sample to refresh the
        mapping preview.
      </p>
    );
  if (profile.render === "traces")
    return <ProfileMappingPreview profile={profile} rows={rows} {...(onNormalized ? {onNormalized} : {})} />;

  const included = columns.some((column) => !column.hidden);
  if (rows.length === 0 || !included) {
    return (
      <p className="grid h-full place-items-center px-6 text-center text-xs text-muted-foreground">
        {included ? "Run a sample in Query to preview rows." : "No columns included yet."}
      </p>
    );
  }
  return <FilterableTablePreview profile={profile} rows={rows} />;
}

function FilterableTablePreview({
  profile,
  rows,
}: {
  profile: ProfileWizardDraft;
  rows: Record<string, unknown>[];
}) {
  const [selection, setSelection] = useState(NO_FILTERS);
  const filtered = useFilteredSample({ profile, selection });
  // A new sample starts from no filters: the filtered rows belong to the old one.
  useEffect(() => setSelection(NO_FILTERS), [rows]);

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
          Cannot apply the filter to the sample: {filtered.error}
        </p>
      ) : null}
      <ProfileMappingPreview
        profile={profile}
        rows={filtered.error ? [] : (filtered.rows ?? rows)}
        filters={{ selection, onChange: setSelection, lookupValues }}
      />
    </div>
  );
}

/**
 * The sample's source rows for a draft with `selection` applied by the backend,
 * or null rows while nothing is selected (the unfiltered sample stands).
 */
function useFilteredSample({
  profile,
  selection,
}: {
  profile: ProfileWizardDraft;
  selection: DataTableFilterSelection;
}): { rows: Record<string, unknown>[] | null; error: string } {
  const [state, setState] = useState<{ rows: Record<string, unknown>[] | null; error: string }>({
    rows: null,
    error: "",
  });
  const active = Object.keys(selection).length > 0;
  const selectionKey = JSON.stringify(selection);
  // The draft's columns are edited without sampling again: only a changed
  // selection queries the backend, with the draft as it stands then.
  const draft = useRef(profile);
  draft.current = profile;

  useEffect(() => {
    if (!active) {
      setState({ rows: null, error: "" });
      return;
    }
    const sampled = sampleRequestProfile(draft.current);
    if (!sampled) {
      setState({ rows: [], error: "the draft has no provider to sample" });
      return;
    }
    let current = true;
    setState((previous) => ({ ...previous, error: "" }));
    fetchJSON<{ mappingInputRows?: Record<string, unknown>[] }>(profileApiPath("profile/sample"), {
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
        if (!response.mappingInputRows)
          return setState({ rows: [], error: "the sample response is missing mappingInputRows" });
        setState({ rows: response.mappingInputRows, error: "" });
      },
      (error: unknown) => {
        if (current) setState({ rows: [], error: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      current = false;
    };
  }, [active, selectionKey]);

  return state;
}
