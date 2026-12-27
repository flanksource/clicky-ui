import { Compartment, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../components/button";
import { JsonSchemaForm } from "../../components/JsonSchemaForm";
import { cn } from "../../lib/utils";
import { SplitPane } from "../../layout/SplitPane";
import { Icon } from "../Icon";
import { UiPlay } from "../../icons";
import type { DataTableMenuAction, DataTablePagination } from "../DataTable";
import { exportFormatOptions, exportScopeOptions } from "../clicky-download";
import { ExportProgress } from "../clicky-export/ExportProgress";
import { useClickyExport } from "../clicky-export/useClickyExport";
import { inferColumns } from "../data-table-utils";
import type { DataTableFilterSelection } from "../data-table-filter-values";
import {
  serverColumnsToDataTableColumns,
  serverFiltersToFilterBar,
  type DataTableFilterLookup,
  type DataTableServerColumn,
} from "../data-table-server-filters";
import { ErrorDetails } from "../diagnostics/ErrorDetails";
import type { ErrorDiagnostics } from "../diagnostics/error-diagnostics";
import {
  queryBrowserEditorExtensions,
  queryBrowserLanguageExtension,
  readQueryBrowserHistory,
  rememberQueryBrowserQuery,
  type QueryBrowserHistoryEntry,
} from "./QueryBrowser.editor";
import { fieldNameOptions } from "./QueryBrowser.fieldNames";
import { QueryBrowserDiagnosticsPanel } from "./QueryBrowserDiagnosticsPanel";
import { QueryBrowserResults } from "./QueryBrowserResults";
import { useDebugAction } from "../useDebugAction";
import {
  QueryBrowserExecutionError,
  type QueryBrowserDiagnostics,
  type QueryBrowserProps,
  type QueryBrowserRequest,
  type QueryBrowserResult,
} from "./QueryBrowser.types";

// The one empty selection. The filters effect re-runs the query whenever `filters` is not the object
// last executed, so a fresh `{}` per run (or per remount) would read as a filter change and run twice.
const NO_FILTERS: DataTableFilterSelection = {};

const EXPORT_FORMATS = exportFormatOptions({
  url: "export",
  download: { formats: ["csv", "excel", "json", "ndjson", "yaml", "markdown", "html"] },
});

export function QueryBrowser({
  id,
  title,
  language = "text",
  initialQuery = "",
  runToken,
  queryLabel = "Query",
  allowEmptyQuery = false,
  runOnMount = false,
  runSlot,
  runActions,
  onExport,
  optionsSchema,
  initialOptions,
  completion,
  onQueryChange,
  onOptionsChange,
  navigator,
  navigatorSplit = 28,
  execute,
  lookupFilterValues,
  renderResults,
  className,
}: QueryBrowserProps) {
  const editorHost = useRef<HTMLDivElement | null>(null);
  const editor = useRef<EditorView | null>(null);
  const languageConfig = useRef(new Compartment());
  const executeRef = useRef<() => void>(() => undefined);
  const consumedRunToken = useRef(runToken);
  const onQueryChangeRef = useRef(onQueryChange);
  const initialQueryRef = useRef(initialQuery);
  // runOnMount fires at most once per mount, and never once the operator has changed the text away
  // from the seed (a seed arriving later replaces the text through the sync effect, which is not an edit).
  const mountRun = useRef<"waiting" | "done">("waiting");
  const [options, setOptions] = useState<Record<string, unknown>>(
    initialOptions ?? {},
  );
  const [result, setResult] = useState<QueryBrowserResult | null>(null);
  const [error, setError] = useState<{
    message: string;
    query: string;
    diagnostics?: QueryBrowserDiagnostics;
    errorDetails?: ErrorDiagnostics;
  } | null>(null);
  const [pending, setPending] = useState(false);
  const [entries, setEntries] = useState<QueryBrowserHistoryEntry[]>(() =>
    readQueryBrowserHistory(id),
  );
  const [filters, setFilters] = useState<DataTableFilterSelection>(NO_FILTERS);
  // What the displayed result came from. A filter re-runs *this*, never the
  // editor's current text — otherwise changing a pill would execute a
  // half-typed edit nobody asked to run.
  const lastRun = useRef<{
    query: string;
    options: Record<string, unknown>;
    filters?: DataTableFilterSelection;
    columns?: DataTableServerColumn[];
  } | null>(null);
  /** The run the rows shown came from, which a run still pending has not replaced. */
  const shownRun = useRef<typeof lastRun.current>(null);
  const executedFilters = useRef<DataTableFilterSelection>(NO_FILTERS);

  // Every run goes through here so the record a filter re-runs from is refreshed
  // in one place: the query, its options, and the columns the source described,
  // which are what a subsequent selection binds to.
  const runRequest = useCallback(
    async (request: QueryBrowserRequest) => {
      setPending(true);
      setError(null);
      const started = performance.now();
      try {
        const next = await execute(request);
        setResult({
          ...next,
          durationMs: next.durationMs ?? performance.now() - started,
        });
        lastRun.current = {
          query: request.query,
          options: request.options,
          ...(request.filters ? { filters: request.filters } : {}),
          ...(next.columns ? { columns: next.columns } : {}),
        };
        shownRun.current = lastRun.current;
      } catch (err) {
        setError({
          message: err instanceof Error ? err.message : String(err),
          query: request.query,
          ...(err instanceof QueryBrowserExecutionError && err.diagnostics
            ? { diagnostics: err.diagnostics }
            : {}),
          ...(err instanceof QueryBrowserExecutionError && err.errorDetails
            ? { errorDetails: err.errorDetails }
            : {}),
        });
      } finally {
        setPending(false);
      }
    },
    [execute],
  );

  const currentQuery = useCallback(() => {
    const view = editor.current;
    if (!view) return initialQuery;
    const selection = view.state.selection.main;
    if (!selection.empty)
      return view.state.sliceDoc(selection.from, selection.to);
    return view.state.doc.toString();
  }, [initialQuery]);

  const run = useCallback(async () => {
    const query = currentQuery().trim();
    if ((!query && !allowEmptyQuery) || pending) return;
    if (query) setEntries(rememberQueryBrowserQuery(id, query));
    // A different statement is a different result set, so neither its filters
    // nor the columns they bind to survive: both name columns the new query may
    // not return.
    const repeat = lastRun.current?.query === query ? lastRun.current : null;
    const carried = repeat ? filters : NO_FILTERS;
    if (carried !== filters) setFilters(carried);
    lastRun.current = { query, options };
    executedFilters.current = carried;
    await runRequest({
      query,
      options,
      ...(Object.keys(carried).length > 0 ? { filters: carried } : {}),
      ...(repeat?.columns ? { columns: repeat.columns } : {}),
    });
  }, [allowEmptyQuery, currentQuery, filters, id, options, pending, runRequest]);

  // A filter pill is not a draft the way query text is: it commits a discrete
  // value on selection, and the bar already debounces its free-text fields. So
  // a change re-runs the last executed query immediately rather than waiting
  // for Run, which is also how the profile catalog behaves.
  const rerunWithFilters = useCallback(
    async (selection: DataTableFilterSelection) => {
      const previous = lastRun.current;
      if (!previous) {
        throw new Error(
          "QueryBrowser: a filter changed before any query had run",
        );
      }
      await runRequest({
        ...previous,
        filters: selection,
        ...(result?.pagination
          ? { pagination: { limit: result.pagination.limit } }
          : {}),
      });
    },
    [result?.pagination, runRequest],
  );

  const rerunAt = useCallback(
    async (pagination: NonNullable<QueryBrowserRequest["pagination"]>) => {
      const previous = lastRun.current;
      if (!previous) {
        throw new Error(
          "QueryBrowser: pagination changed before any query had run",
        );
      }
      await runRequest({ ...previous, pagination });
    },
    [runRequest],
  );

  // "Debug" reveals the console, which already holds the record for the run
  // that produced the rows on screen. It used to re-execute the query with a
  // `debug` flag — so the diagnostics described a *different* execution from
  // the one being looked at, and cost the backend a second full run to say so.
  const debugAction = useDebugAction();

  useEffect(() => {
    if (!lastRun.current) return;
    if (filters === executedFilters.current) return;
    executedFilters.current = filters;
    void rerunWithFilters(filters);
  }, [filters, rerunWithFilters]);

  // Before the effects below, which run the query and mount the editor with them.
  useLayoutEffect(() => {
    executeRef.current = () => void run();
    onQueryChangeRef.current = onQueryChange;
    initialQueryRef.current = initialQuery;
  });

  useEffect(() => {
    if (!editorHost.current) return;
    const view = new EditorView({
      parent: editorHost.current,
      state: EditorState.create({
        doc: initialQuery,
        extensions: queryBrowserEditorExtensions(
          () => executeRef.current(),
          (query) => {
            if (query !== initialQueryRef.current) mountRun.current = "done";
            onQueryChangeRef.current?.(query);
          },
          languageConfig.current.of(
            queryBrowserLanguageExtension(language, completion),
          ),
        ),
      }),
    });
    editor.current = view;
    return () => {
      editor.current = null;
      view.destroy();
    };
  }, [id, language]);

  useEffect(() => {
    const view = editor.current;
    if (!view) return;
    view.dispatch({
      effects: languageConfig.current.reconfigure(
        queryBrowserLanguageExtension(language, completion),
      ),
    });
  }, [completion, language]);

  const optionsPre = useMemo(() => [fieldNameOptions(completion)], [completion]);

  useEffect(() => {
    const view = editor.current;
    if (!view || view.state.doc.toString() === initialQuery) return;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: initialQuery },
    });
  }, [initialQuery]);

  useEffect(() => {
    setOptions(initialOptions ?? {});
  }, [initialOptions]);

  const updateOptions = useCallback(
    (next: Record<string, unknown>) => {
      setOptions(next);
      onOptionsChange?.(next);
    },
    [onOptionsChange],
  );

  useEffect(() => {
    setEntries(readQueryBrowserHistory(id));
    setResult(null);
    setError(null);
    setFilters(NO_FILTERS);
    lastRun.current = null;
    executedFilters.current = NO_FILTERS;
  }, [id]);

  // Declared after the initialQuery sync so the editor already holds the seeded
  // query; the cursor is collapsed so a stale selection cannot narrow the run.
  useEffect(() => {
    if (runToken === consumedRunToken.current) return;
    consumedRunToken.current = runToken;
    if (runToken == null) return;
    editor.current?.dispatch({ selection: { anchor: 0 } });
    executeRef.current();
  }, [runToken]);

  // Declared after the editor, the seed sync and the options sync, so the first pass sees the
  // seeded query and options. Runs through the same action as Run; the ref makes a StrictMode
  // remount, a re-render and a later prop change no-ops.
  useEffect(() => {
    if (!runOnMount || mountRun.current === "done") return;
    const view = editor.current;
    if (!view) return;
    if (!view.state.doc.toString().trim() && !allowEmptyQuery) return;
    mountRun.current = "done";
    executeRef.current();
  }, [runOnMount, allowEmptyQuery, initialQuery]);

  const rows = result?.rows ?? [];
  const described = result?.columns ?? [];
  const columns = useMemo(
    () =>
      described.length > 0
        ? serverColumnsToDataTableColumns<Record<string, unknown>>(described)
        : inferColumns(rows, { literalKeys: true }),
    [described, rows],
  );
  const lookupValues = useMemo<DataTableFilterLookup | undefined>(() => {
    if (!lookupFilterValues) return undefined;
    return (request) => {
      const previous = lastRun.current;
      if (!previous) {
        throw new Error(
          "QueryBrowser: a filter lookup ran before any query had",
        );
      }
      return lookupFilterValues({ ...request, ...previous, filters });
    };
  }, [filters, lookupFilterValues]);
  const filterConfig = useMemo(
    () =>
      serverFiltersToFilterBar(
        described,
        filters,
        setFilters,
        lookupValues ? { lookupValues } : {},
      ),
    [described, filters, lookupValues],
  );
  const serverFiltered =
    filterConfig.filters.length > 0 || filterConfig.timeRange !== undefined;
  const tablePagination = useMemo<DataTablePagination | undefined>(() => {
    const pagination = result?.pagination;
    if (!pagination) return undefined;
    const shared = {
      pageSize: pagination.limit,
      ...(pagination.total !== undefined ? { total: pagination.total } : {}),
      ...(pagination.totalRelation === "eq" ||
      pagination.totalRelation === "gte"
        ? { totalRelation: pagination.totalRelation }
        : {}),
      hasMore: pagination.hasMore,
      onPageSizeChange: (limit: number) => void rerunAt({ limit }),
    };
    if (pagination.mode === "cursor") {
      return {
        ...shared,
        page: 0,
        cursor: {
          ...(pagination.cursor ? { current: pagination.cursor } : {}),
          ...(pagination.nextCursor ? { next: pagination.nextCursor } : {}),
          onCursorChange: (cursor: string | undefined) =>
            void rerunAt({
              limit: pagination.limit,
              ...(cursor ? { cursor } : {}),
            }),
        },
      };
    }
    const page = Math.floor((pagination.offset ?? 0) / pagination.limit);
    return {
      ...shared,
      page,
      onPageChange: (nextPage: number) =>
        void rerunAt({
          limit: pagination.limit,
          offset: nextPage * pagination.limit,
        }),
    };
  }, [rerunAt, result?.pagination]);
  const [exportedRows, setExportedRows] = useState(0);
  const exportRows = async ({ format, scope }: { format: string; scope: string | undefined }) => {
    const previous = shownRun.current;
    if (!previous || !onExport)
      throw new Error("QueryBrowser: an export ran before any query had");
    const page = result?.pagination;
    setExportedRows(0);
    await onExport({
      ...previous,
      format,
      ...(page
        ? {
            scope: scope as "page" | "all",
            pagination: {
              limit: page.limit,
              ...(page.offset ? { offset: page.offset } : {}),
              ...(page.cursor ? { cursor: page.cursor } : {}),
            },
          }
        : {}),
    }, setExportedRows);
  };
  const exporter = useClickyExport({
    formats: onExport && rows.length > 0 ? EXPORT_FORMATS : [],
    scopes: exportScopeOptions(
      {
        scopes: result?.pagination ? ["page", "all"] : ["page"],
        ...(result?.exportRows ? { formatMaxRows: result.exportRows } : {}),
      },
      tablePagination,
    ),
    onDownload: exportRows,
    pendingContent: <ExportProgress rows={exportedRows} />,
  });
  const menuActions = [exporter.action, debugAction].filter(
    (action): action is DataTableMenuAction => action !== undefined,
  );
  const defaultResults = (
    <>
    {exporter.dialog}
    <QueryBrowserResults
      result={result}
      pending={pending}
      {...(title ? { title } : {})}
      queryLabel={queryLabel}
      columns={columns}
      filterConfig={filterConfig}
      serverFiltered={serverFiltered}
      {...(tablePagination ? { pagination: tablePagination } : {})}
      {...(menuActions.length > 0 ? { menuActions } : {})}
    />
    </>
  );

  const runButton = (
    <Button
      size="sm"
      onClick={() => void run()}
      loading={pending}
      loadingLabel={pending ? "Running" : undefined}
    >
      <Icon icon={UiPlay} className="size-4" />
      Run
    </Button>
  );

  const workspace = (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <div className="min-w-0 flex-1">
          {title && <h2 className="truncate text-sm font-semibold">{title}</h2>}
          <p className="text-xs text-muted-foreground">{queryLabel}</p>
        </div>
        {entries.length > 0 && (
          <select
            aria-label="Query history"
            defaultValue=""
            onChange={(event) => {
              const query = event.target.value;
              const view = editor.current;
              if (!view || !query) return;
              view.dispatch({
                changes: { from: 0, to: view.state.doc.length, insert: query },
              });
              event.target.value = "";
            }}
            className="h-8 max-w-52 rounded-md border bg-background px-2 text-xs"
          >
            <option value="">History</option>
            {entries.map((entry) => (
              <option key={`${entry.at}:${entry.query}`} value={entry.query}>
                {entry.query.replace(/\s+/g, " ").slice(0, 80)}
              </option>
            ))}
          </select>
        )}
        {runActions}
        {runSlot === undefined ? runButton : runSlot ? createPortal(runButton, runSlot) : null}
      </div>
      {optionsSchema &&
        Object.keys(optionsSchema.properties ?? {}).length > 0 && (
          <div className="border-b px-3 py-2">
            <JsonSchemaForm
              schema={optionsSchema}
              value={options}
              onChange={updateOptions}
              pre={optionsPre}
              size="sm"
              inline
              showPreferencesMenu={false}
              persistPreferences={false}
            />
          </div>
        )}
      <div ref={editorHost} className="h-[34%] min-h-44 border-b" />
      <div className="flex min-h-0 flex-1 flex-col overflow-auto p-3">
        {error ? (
          <div className="space-y-3">
            <ErrorDetails
              diagnostics={{
                ...(error.errorDetails ?? {
                  message: error.message,
                  context: [],
                }),
                context: [
                  ...(error.errorDetails?.context ?? []),
                  ["Query", error.query],
                  ["Language", language],
                ],
              }}
            />
            {error.diagnostics && (
              <QueryBrowserDiagnosticsPanel diagnostics={error.diagnostics} />
            )}
          </div>
        ) : result && renderResults ? (
          renderResults({ result, defaultView: defaultResults })
        ) : (
          defaultResults
        )}
      </div>
    </div>
  );

  return (
    <div className={cn("h-[calc(100vh-15rem)] min-h-[32rem] min-w-0", className)}>
      {navigator ? (
        <SplitPane defaultSplit={navigatorSplit} left={navigator} right={workspace} />
      ) : (
        workspace
      )}
    </div>
  );
}
