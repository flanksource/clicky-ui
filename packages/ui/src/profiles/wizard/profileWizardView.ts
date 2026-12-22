import { SQL_PROVIDERS } from "../fields/profileParamModel";
import type { ParamDraft, ProfileColumn, ProfileWizardDraft } from "./profileWizardModel";

export type ProfileView = "table" | "logs" | "traces";

export const PROFILE_VIEW_OPTIONS: { value: ProfileView; label: string; description: string }[] = [
  { value: "table", label: "Table", description: "One row per result, in the columns below" },
  { value: "logs", label: "Logs", description: "Log lines by time, with levels, message search and a time window" },
  { value: "traces", label: "Traces", description: "Spans grouped into traces, with a waterfall and a time window" },
];

const TIME_NAMES = ["timestamp", "@timestamp", "ts", "time", "started_at", "start_time", "startedat", "starttime", "created_at"];
const ID_NAMES = ["id", "_id", "uuid", "row_id", "event_id"];
const SPAN_ORDER = ["service", "operation", "duration_ms", "status"];
const LOG_ORDER = ["level", "severity", "logger", "service", "namespace", "pod", "container", "thread", "message"];
const SPAN_FIELDS = ["trace_id", "span_id", "duration_ms", "service", "operation"];

const named = (columns: ProfileColumn[], names: string[]) =>
  names.map((name) => columns.find((column) => column.name.toLowerCase() === name)).find(Boolean);

/** The column events are placed in time by: a conventionally named datetime, else the first datetime. */
export function profileTimeColumn(columns: ProfileColumn[]): ProfileColumn | undefined {
  const times = columns.filter((column) => column.type === "datetime");
  return named(times, TIME_NAMES) ?? times[0];
}

/** Why a sampled result cannot be shown in a view, or undefined when it can. */
export function profileViewUnavailable(view: ProfileView, columns: ProfileColumn[]): string | undefined {
  if (view === "table") return undefined;
  if (!profileTimeColumn(columns)) return "Needs a date/time field";
  const missing = (view === "logs" ? ["message"] : SPAN_FIELDS).filter((name) => !named(columns, [name]));
  return missing.length ? `Needs ${missing.join(", ")}` : undefined;
}

/** The view a freshly sampled result reads best in. */
export function suggestedProfileView(columns: ProfileColumn[]): ProfileView {
  return (["traces", "logs"] as const).find((view) => !profileViewUnavailable(view, columns)) ?? "table";
}

/** Whether a sample still describes the draft: one that finishes after the query was edited says nothing about it. */
export function sampleDescribes(sampled: ProfileWizardDraft, draft: ProfileWizardDraft): boolean {
  return sampled.query === draft.query && sampled.provider?.connection === draft.provider?.connection;
}

export function profileView(draft: ProfileWizardDraft): ProfileView {
  return draft.render === "logs" || draft.render === "traces" ? draft.render : "table";
}

const isWindowParam = (param: ParamDraft) => param.role === "time-from" || param.role === "time-to";

/** A window bound to a result column is the view's; one without a field is read by the author's own query. */
const isViewWindow = (param: ParamDraft) => isWindowParam(param) && Boolean(param.field);

/**
 * Sets the view and everything it needs to be useful: its columns in reading
 * order, newest first, and a time window that defaults to the last hour so
 * opening the profile never reads the whole table. Choosing Table again takes
 * the window and order back out.
 */
export function withProfileView(draft: ProfileWizardDraft, view: ProfileView): ProfileWizardDraft {
  const { render: _render, order: _order, spans: _spans, ...rest } = draft;
  const columns = draft.columns ?? [];
  const params = (draft.params ?? []).filter((param) => !isViewWindow(param));
  const next: ProfileWizardDraft = { ...rest };
  if (params.length) next.params = params;
  else delete next.params;
  const time = profileTimeColumn(columns);
  if (view === "table" || !time) return next;

  const source = time.source ?? time.name;
  const id = named(columns, view === "traces" ? ["span_id"] : ID_NAMES);
  return {
    ...next,
    render: view,
    columns: inReadingOrder(columns, time, view === "logs" ? LOG_ORDER : SPAN_ORDER),
    ...(view === "traces" ? { spans: { startedAt: { source } } } : {}),
    // Only a unique last column makes an order pages can resume from.
    ...(id ? { order: [{ column: source, desc: true }, { column: id.source ?? id.name, unique: true }] } : {}),
    ...(SQL_PROVIDERS.includes(draft.provider?.type ?? "") && !params.some(isWindowParam) ? { params: [...params, ...windowParams(source)] } : {}),
  };
}

/**
 * The draft with its view chosen but nothing bound to a column: a new query may
 * not return the columns the last one did, and a window over one it lacks fails
 * the sample that would find that out.
 */
export function withoutViewBindings(draft: ProfileWizardDraft): ProfileWizardDraft {
  const view = profileView(draft);
  const table = withProfileView(draft, "table");
  return view === "table" ? table : { ...table, render: view };
}

function windowParams(field: string): ParamDraft[] {
  return [
    { name: "from", label: "From", type: "datetime", role: "time-from", default: "now-1h", field },
    { name: "to", label: "To", type: "datetime", role: "time-to", field },
  ];
}

/** Time first, then the view's own columns, then the rest; ids and long payloads stay behind them. */
function inReadingOrder(columns: ProfileColumn[], time: ProfileColumn, order: string[]): ProfileColumn[] {
  const rank = (column: ProfileColumn) => {
    if (column === time) return -1;
    const index = order.indexOf(column.name.toLowerCase());
    return index < 0 ? order.length : index;
  };
  return [...columns].sort((a, b) => rank(a) - rank(b));
}
