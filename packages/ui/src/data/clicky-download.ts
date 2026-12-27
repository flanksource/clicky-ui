import type { StaticIconComponent } from "./Icon";
import {
  UiComment,
  UiEye,
  UiFileCode,
  UiFileSpreadsheet,
  UiFileText,
  UiJson,
  UiMarkdown,
  UiTable,
} from "../icons";
import type { DataTablePagination } from "./DataTable";
import type {
  ClickyExportFormatOption,
  ClickyExportScopeOption,
} from "./clicky-export/ClickyExportDialog";
import { randomUUID } from "../lib/random-uuid";
import { stripSurroundingChars } from "../lib/string";
import { followDownload, type FollowDownload } from "./clicky-download-status";

// Remote format and download helpers shared by the Clicky viewer and
// useClickyTableMenu. Kept out of Clicky.tsx so the hook can be exported without
// breaking fast refresh (react/only-export-components).

export const CLICKY_PRIMARY_VIEW_FORMATS = ["clicky", "json"] as const;
export const CLICKY_OVERFLOW_VIEW_FORMATS = [
  "pdf",
  "html",
  "markdown",
  "yaml",
  "csv",
  "pretty",
  "excel",
  "slack",
] as const;
const CLICKY_DOWNLOAD_FORMATS = [
  "yaml",
  "json",
  "csv",
  "pdf",
  "markdown",
] as const;

export type ClickyPrimaryViewFormat =
  (typeof CLICKY_PRIMARY_VIEW_FORMATS)[number];
export type ClickyOverflowViewFormat =
  (typeof CLICKY_OVERFLOW_VIEW_FORMATS)[number];
export type ClickyRemoteFormat =
  | ClickyPrimaryViewFormat
  | ClickyOverflowViewFormat
  | "ndjson";

export type ClickyDownloadOptions = {
  recorded?: { loaded: number; through: number };
  /** Show all advertised download formats in the overflow menu. */
  all?: boolean;
  /** Plural noun for the exported rows, e.g. "spans". Defaults to "rows". */
  rowNoun?: string;
  /** Override the download menu label. */
  label?: string;
  /** Formats advertised by the endpoint. Defaults to Clicky's legacy set. */
  formats?: ClickyRemoteFormat[];
  /** Result ranges advertised by the endpoint. Legacy endpoints omit this. */
  scopes?: ClickyDownloadScope[];
  /** Whether all-row export streams or uses a compatibility buffer. */
  allRowsMode?: "streaming" | "buffered";
  /** Per-format server row caps, for example `{ pdf: 1000 }`. */
  formatMaxRows?: Partial<Record<ClickyRemoteFormat, number>>;
  /** Prepare an export-specific resource before the native download starts. */
  prepare?: (request: {
    format: ClickyRemoteFormat;
    scope?: ClickyDownloadScope;
  }) => Promise<{ url: string; label?: string }>;
};

export type ClickyDownloadScope = "page" | "all";

export function getDownloadFormats({
  url,
  download,
}: {
  url?: string | undefined;
  download?: ClickyDownloadOptions | undefined;
}): ClickyRemoteFormat[] {
  const enabled = download ? (download.all ?? true) : !!url;

  if (!enabled || !url) {
    return [];
  }

  return download?.formats?.length
    ? [...download.formats]
    : [...CLICKY_DOWNLOAD_FORMATS];
}

function getDownloadScopes(
  download?: ClickyDownloadOptions,
): Array<ClickyDownloadScope | undefined> {
  return download?.scopes?.length ? download.scopes : [undefined];
}

/** Whether every row of a range is known to fit, which leaves a limit nothing to say. */
function fitsWithin(
  maxRows: number,
  scope: ClickyDownloadScope | undefined,
  pagination: DataTablePagination | undefined,
) {
  if (scope === "page") return pagination?.pageSize !== undefined && pagination.pageSize <= maxRows;
  return (
    pagination?.total !== undefined && pagination.totalRelation !== "gte" && pagination.total <= maxRows
  );
}

function downloadDescription(
  format: ClickyRemoteFormat,
  scope: ClickyDownloadScope | undefined,
  download?: ClickyDownloadOptions,
  pagination?: DataTablePagination,
) {
  const maxRows = download?.formatMaxRows?.[format];
  if (maxRows && !fitsWithin(maxRows, scope, pagination)) {
    return `Limited to ${maxRows.toLocaleString()} rows`;
  }
  if (scope === "all" && download?.allRowsMode === "buffered") {
    return "Compatibility mode buffers the complete result";
  }
  if (scope === "all" && (format === "excel" || format === "pdf")) {
    return "Arrives once the whole file is written";
  }
  if (scope === "all" && download?.allRowsMode === "streaming") {
    return "Streams rows as they are read";
  }
  return undefined;
}

// exportFormatOptions describes the advertised formats for the export dialog.
// The dialog is presentational and knows nothing about Clicky's formats, so the
// labels, icons and blurbs are resolved here, from the same metadata the view
// switcher reads.
export function exportFormatOptions({
  url,
  download,
}: {
  url?: string | undefined;
  download?: ClickyDownloadOptions | undefined;
}): ClickyExportFormatOption[] {
  if (!url) return [];
  return getDownloadFormats({ url, download }).map((format) => {
    const meta = getRemoteFormatMeta(format);
    return {
      format,
      label: meta.label,
      description: meta.description,
      icon: meta.icon,
      ...(meta.iconClassName ? { iconClassName: meta.iconClassName } : {}),
    };
  });
}

// exportScopeOptions describes the ranges the endpoint serves. The per-format
// note is a function rather than a string because a ceiling belongs to a format
// and a range together: a PDF stops at 1,000 rows, the CSV beside it does not.
//
// The all-rows label carries the count the table was told, because "all" is the
// one number a person needs before starting an export and the only one the page
// in front of them does not show.
export function exportScopeOptions(
  download?: ClickyDownloadOptions,
  pagination?: DataTablePagination,
): ClickyExportScopeOption[] {
  return getDownloadScopes(download).map((scope) => ({
    scope,
    label: download?.recorded
      ? scope === "page"
        ? `Loaded ${download.rowNoun ?? "rows"} (${download.recorded.loaded.toLocaleString()})`
        : "All matching"
      : scope === "all" || scope === undefined
        ? allRowsLabel(pagination, download?.rowNoun ?? "rows")
        : download?.rowNoun
          ? `Current page of ${download.rowNoun}`
          : "Current page",
    note: (format: string) => downloadDescription(format as ClickyRemoteFormat, scope, download, pagination),
  }));
}

// allRowsLabel states the total when the backend gave one. A "gte" total is a
// lower bound a backend stopped counting at, so it is rendered as one rather
// than as a count nobody promised.
function allRowsLabel(pagination: DataTablePagination | undefined, noun: string): string {
  const total = pagination?.total;
  if (total === undefined) return `All ${noun}`;
  const count = total.toLocaleString();
  return pagination?.totalRelation === "gte"
    ? `All ${count}+ ${noun}`
    : `All ${count} ${noun}`;
}

// runClickyDownload starts a download, and rejects with the reason it could not:
// the export dialog stays open on one. Where the server follows downloads it
// settles once the file is written rather than once it is started.
export async function runClickyDownload({
  url,
  format,
  scope,
  download,
  follow,
  onProgress,
}: {
  url: string;
  format: ClickyRemoteFormat;
  scope?: ClickyDownloadScope | undefined;
  download?: ClickyDownloadOptions | undefined;
  follow?: FollowDownload | undefined;
  onProgress?: ((rows: number) => void) | undefined;
}): Promise<void> {
  const prepared = download?.prepare
    ? await download.prepare({ format, ...(scope ? { scope } : {}) })
    : { url, ...(download?.label ? { label: download.label } : {}) };
  if (!prepared.url.trim()) {
    throw new Error("The prepared download URL is empty");
  }
  const target = buildDownloadUrl(
    prepared.url,
    format,
    prepared.label ?? download?.label,
    scope,
    download?.recorded,
  );
  const followed = follow?.(target, randomUUID());
  if (followed) await downloadFollowed(followed, onProgress);
  else triggerDownload(target);
}

/**
 * Downloads url and settles once its file is written, as statusUrl answers. Each has a frame of its own:
 * a second download would otherwise replace one the server has not begun to answer.
 */
export async function downloadFollowed(
  { url, statusUrl }: { url: string; statusUrl: string },
  onProgress?: (rows: number) => void,
): Promise<void> {
  const frame = triggerDownload(url, `${CLICKY_DOWNLOAD_FRAME_ID}-${randomUUID()}`);
  try {
    await followDownload(statusUrl, onProgress);
  } finally {
    frame.remove();
  }
}

export function getRemoteFormatMeta(format: ClickyRemoteFormat): {
  label: string;
  description: string;
  icon: StaticIconComponent;
  iconClassName?: string;
  accept: string;
} {
  switch (format) {
    case "clicky":
      return {
        label: "Clicky",
        description: "Rendered Clicky JSON with the rich Clicky viewer",
        icon: UiEye,
        accept:
          "application/json+clicky, application/clicky+json;q=0.9, application/json;q=0.8,*/*;q=0.7",
      };
    case "json":
      return {
        label: "JSON",
        description: "Plain JSON for inspecting the raw response body",
        icon: UiJson,
        accept: "application/json, text/plain;q=0.8,*/*;q=0.7",
      };
    case "ndjson":
      return {
        label: "NDJSON",
        description: "Newline-delimited JSON for streaming data pipelines",
        icon: UiJson,
        accept: "application/x-ndjson, application/ndjson;q=0.9,*/*;q=0.7",
      };
    case "pdf":
      return {
        label: "PDF",
        description: "Portable document for sharing and printing",
        icon: UiFileText,
        iconClassName: "text-rose-600 dark:text-rose-400",
        accept: "application/pdf, */*;q=0.7",
      };
    case "html":
      return {
        label: "HTML",
        description: "Browser-ready HTML preview of the formatted output",
        icon: UiFileCode,
        accept: "text/html, */*;q=0.7",
      };
    case "markdown":
      return {
        label: "Markdown",
        description: "Markdown formatted for docs, comments, and chat",
        icon: UiMarkdown,
        accept: "text/markdown, text/plain;q=0.8,*/*;q=0.7",
      };
    case "yaml":
      return {
        label: "YAML",
        description: "YAML for config-friendly inspection and export",
        icon: UiFileCode,
        iconClassName: "text-violet-600 dark:text-violet-400",
        accept: "application/yaml, text/yaml;q=0.9, text/plain;q=0.8,*/*;q=0.7",
      };
    case "csv":
      return {
        label: "CSV",
        description: "Comma-separated values for spreadsheets and imports",
        icon: UiFileSpreadsheet,
        iconClassName: "text-emerald-600 dark:text-emerald-400",
        accept: "text/csv, text/plain;q=0.8,*/*;q=0.7",
      };
    case "pretty":
      return {
        label: "Pretty",
        description: "Human-readable plain text output from the formatter",
        icon: UiFileCode,
        accept: "text/plain, */*;q=0.7",
      };
    case "excel":
      return {
        label: "Excel",
        description: "Spreadsheet workbook for offline analysis",
        icon: UiTable,
        accept:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, */*;q=0.7",
      };
    case "slack":
      return {
        label: "Slack",
        description: "Slack Block Kit JSON for chat-native output",
        icon: UiComment,
        accept:
          "application/vnd.slack.block-kit+json, application/json;q=0.8,*/*;q=0.7",
      };
  }
}

export function buildFormatUrl(url: string, format: ClickyRemoteFormat) {
  const base =
    typeof window === "undefined" ? "http://localhost" : window.location.origin;
  const resolved = new URL(url, base);
  resolved.searchParams.set(
    "format",
    format === "clicky" ? "clicky-json" : format,
  );

  if (isAbsoluteUrl(url)) {
    return resolved.toString();
  }

  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}

export function buildDownloadUrl(
  url: string,
  format: ClickyRemoteFormat,
  label?: string | undefined,
  scope?: ClickyDownloadScope | undefined,
  recorded?: ClickyDownloadOptions["recorded"],
) {
  const formatted = buildFormatUrl(url, format);
  const base =
    typeof window === "undefined" ? "http://localhost" : window.location.origin;
  const resolved = new URL(formatted, base);
  resolved.searchParams.set("filename", downloadFilename(url, format, label));
  resolved.searchParams.set("_download", Date.now().toString());
  if (recorded) {
    resolved.searchParams.set("toSeq", String(recorded.through));
    resolved.searchParams.delete("cursor");
    if (scope === "page") resolved.searchParams.set("exportLimit", String(recorded.loaded));
    scope = "all";
  }
  if (scope) {
    resolved.searchParams.set("scope", scope);
  }
  if (scope === "all") {
    resolved.searchParams.delete("limit");
    resolved.searchParams.delete("offset");
    resolved.searchParams.delete("page");
  }

  if (isAbsoluteUrl(formatted)) {
    return resolved.toString();
  }

  return `${resolved.pathname}${resolved.search}${resolved.hash}`;
}

function downloadFilename(
  url: string,
  format: ClickyRemoteFormat,
  label?: string | undefined,
) {
  const stem = sanitizeFilenameStem(
    label || filenameStemFromUrl(url) || "clicky-output",
  );
  return `${stem}${downloadExtension(format)}`;
}

function filenameStemFromUrl(url: string) {
  const base =
    typeof window === "undefined" ? "http://localhost" : window.location.origin;
  const resolved = new URL(url, base);
  const segment = resolved.pathname.split("/").filter(Boolean).at(-1);
  return segment ?? "";
}

function sanitizeFilenameStem(value: string) {
  const cleaned = stripSurroundingChars(
    value
      .trim()
      .replace(/\.[a-z0-9]+$/i, "")
      .replace(/[^a-z0-9._-]+/gi, "-")
      .replace(/-+/g, "-"),
    "._-",
  );

  return cleaned || "clicky-output";
}

function downloadExtension(format: ClickyRemoteFormat) {
  switch (format) {
    case "clicky":
      return ".clicky.json";
    case "json":
      return ".json";
    case "ndjson":
      return ".ndjson";
    case "pdf":
      return ".pdf";
    case "html":
      return ".html";
    case "markdown":
      return ".md";
    case "yaml":
      return ".yaml";
    case "csv":
      return ".csv";
    case "pretty":
      return ".txt";
    case "excel":
      return ".xlsx";
    case "slack":
      return ".slack.json";
  }
}

const CLICKY_DOWNLOAD_FRAME_ID = "clicky-download-frame";

/** Starts a native browser download of url, in a frame so that a refusal does not leave the page. */
function triggerDownload(url: string, id = CLICKY_DOWNLOAD_FRAME_ID): HTMLIFrameElement {
  let frame = document.getElementById(id) as HTMLIFrameElement | null;
  if (!frame) {
    frame = document.createElement("iframe");
    frame.id = id;
    frame.name = id;
    frame.title = "Clicky download target";
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    frame.style.display = "none";
    document.body.appendChild(frame);
  }

  frame.src = url;
  return frame;
}

function isAbsoluteUrl(url: string) {
  return /^[a-z][a-z\d+\-.]*:/i.test(url) || url.startsWith("//");
}
