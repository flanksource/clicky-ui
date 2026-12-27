import type { ReactNode } from "react";
import type { JsonSchemaObject } from "../../components/json-schema-form-types";
import type { ErrorDiagnostics } from "../diagnostics/error-diagnostics";
import type { DataTableFilterSelection } from "../data-table-filter-values";
import type {
  DataTableFilterLookupRequest,
  DataTableFilterLookupResult,
  DataTableServerColumn,
} from "../data-table-server-filters";
import type { QueryBrowserCompletion } from "./QueryBrowser.completion";
import type { QueryBrowserLanguage } from "./QueryBrowser.editor";

export type QueryBrowserPagination = {
  mode: "offset" | "cursor";
  limit: number;
  offset?: number;
  cursor?: string;
  nextCursor?: string;
  hasMore: boolean;
  total?: number;
  totalRelation: "eq" | "gte" | "unknown";
  consistency: "live" | "snapshot";
};

export type QueryBrowserDiagnostics = {
  provider: string;
  request: {
    /** The statement the provider issued, with every runtime filter folded in. */
    query?: string;
    /** The same query before the provider composed the run onto it. */
    rendered?: string;
    connection?: string;
    arguments?: unknown[];
    options?: Record<string, unknown>;
    details?: Record<string, unknown>;
    /** The HTTP exchange the request rode on, for a provider that speaks HTTP. */
    method?: string;
    url?: string;
    headers?: Record<string, string>;
  };
  response?: {
    durationMs?: number;
    returnedRows?: number;
    pages?: number;
    details?: Record<string, unknown>;
    preview?: string;
    contentType?: string;
    truncated?: boolean;
    status?: number;
    headers?: Record<string, string>;
  };
  error?: string;
};

export class QueryBrowserExecutionError extends Error {
  constructor(
    message: string,
    readonly diagnostics?: QueryBrowserDiagnostics,
    readonly errorDetails?: ErrorDiagnostics,
  ) {
    super(message);
    this.name = "QueryBrowserExecutionError";
  }
}

export type QueryBrowserResult = {
  rows?: Record<string, unknown>[];
  columns?: DataTableServerColumn[];
  affectedRows?: number;
  durationMs?: number;
  message?: string;
  truncated?: boolean;
  limit?: number;
  metadata?: Record<string, unknown>;
  pagination?: QueryBrowserPagination;
  /** About how many rows like these a file of each export format holds. */
  exportRows?: Record<string, number>;
  diagnostics?: QueryBrowserDiagnostics;
};

export type QueryBrowserRequest = {
  query: string;
  options: Record<string, unknown>;
  filters?: DataTableFilterSelection;
  columns?: DataTableServerColumn[];
  pagination?: { limit: number; offset?: number; cursor?: string };
};

/** The run whose rows are on screen, to be written as a file. */
export type QueryBrowserExportRequest = QueryBrowserRequest & {
  format: string;
  /** Which rows of a paged result: the page shown, or all. A result without pages names none. */
  scope?: "page" | "all" | undefined;
};

export type QueryBrowserExport = (
  request: QueryBrowserExportRequest,
  onProgress: (rows: number) => void,
) => Promise<void>;

export type QueryBrowserFilterLookupRequest = DataTableFilterLookupRequest & {
  query: string;
  options: Record<string, unknown>;
  filters: DataTableFilterSelection;
  columns?: DataTableServerColumn[];
};

export type QueryBrowserFilterLookup = (
  request: QueryBrowserFilterLookupRequest,
) => Promise<DataTableFilterLookupResult>;

export type QueryBrowserResultContext = {
  result: QueryBrowserResult;
  defaultView: ReactNode;
};

// The optional props admit an explicit `undefined` — the same convention the
// rest of the package follows (see data/CodeBlock.tsx). Passing a
// possibly-absent value straight through, `className={maybe}`, is ordinary
// React, and under exactOptionalPropertyTypes a bare `?:` rejects it.
export type QueryBrowserProps = {
  id: string;
  title?: string | undefined;
  language?: QueryBrowserLanguage | undefined;
  initialQuery?: string | undefined;
  /** Change after an explicit navigator Run action to execute the full seeded query once. */
  runToken?: number | undefined;
  queryLabel?: string | undefined;
  allowEmptyQuery?: boolean | undefined;
  /**
   * Runs the seeded query once when the browser first has something to run, as if the operator had
   * pressed Run: the editor holds a non-empty `initialQuery` (or `allowEmptyQuery` is set) and the
   * seeded `initialOptions` are applied. Default false: the browser opens on the form and waits for
   * Run. It runs through the Run action, so loading, errors and `onQueryChange` / `onOptionsChange`
   * behave as for any run, and at most once per mount (React StrictMode included): not again on
   * re-render, on a `runToken` change, or after the operator edits the query. `initialOptions` that
   * arrive after that run are not awaited, so mount the browser once they are known.
   */
  runOnMount?: boolean | undefined;
  /**
   * Where the Run button lives. Omitted, Run sits in the query header. A host
   * that owns a toolbar of its own passes that toolbar's element and Run is
   * portalled into it, keeping the browser's pending state and selection-aware
   * run semantics. `null` is a slot that has not mounted yet: Run renders nowhere
   * until the element arrives, rather than flashing in the header first.
   */
  runSlot?: HTMLElement | null | undefined;
  /** Commands of the host's that belong with Run, rendered right before it in the query header. */
  runActions?: ReactNode | undefined;
  /**
   * Downloads the rows on screen as a file; "Export…" is offered in the results' menu only with it.
   * Resolves once the file is written, reporting the rows written so far as it goes.
   */
  onExport?: QueryBrowserExport | undefined;
  optionsSchema?: JsonSchemaObject | undefined;
  initialOptions?: Record<string, unknown> | undefined;
  completion?: QueryBrowserCompletion | undefined;
  onQueryChange?: ((query: string) => void) | undefined;
  onOptionsChange?: ((options: Record<string, unknown>) => void) | undefined;
  navigator?: ReactNode | undefined;
  /** Initial navigator width as a percentage; the splitter remains draggable. */
  navigatorSplit?: number | undefined;
  execute: (request: QueryBrowserRequest) => Promise<QueryBrowserResult>;
  lookupFilterValues?: QueryBrowserFilterLookup | undefined;
  renderResults?: ((context: QueryBrowserResultContext) => ReactNode) | undefined;
  className?: string | undefined;
};
