// What a host compiles against for the surface added to the data, jvm, components and rpc entry
// points: each value is checked with `satisfies` so a renamed or re-typed prop breaks this file.
import { createElement } from "react";
import { ConfirmDialog, FilterBar, type ConfirmDialogProps, type FilterBarLookupFilter, type FilterBarRangeProps, type TimeRangeProps } from "@flanksource/clicky-ui/components";
import {
  TreeDataTable,
  resolveDateMath,
  type TimeseriesPoint,
  type TreeDataTableProps,
  type TrendSeries,
} from "@flanksource/clicky-ui/data";
import {
  JvmDiagnosticsWorkspace,
  patchesFromStatus,
  useJvmPatches,
  type JvmDiagnosticsClient,
  type JvmDiagnosticsSection,
  type JvmMetrics,
  type JvmStatus,
  type ThreadDetailProps,
  type ThreadsSurfaceProps,
} from "@flanksource/clicky-ui/jvm";
import { InlineError, type InlineErrorProps } from "@flanksource/clicky-ui/rpc";

// data: date math, gaps in a series, a tree table with a host-owned sort.
export const instant: Date | null = resolveDateMath("now-1h", new Date("2026-04-15T12:00:00.000Z"));
export const withGap = [
  { at: "2026-04-15T12:00:00Z", value: 1 },
  { at: "2026-04-15T12:00:05Z", value: null },
] satisfies TimeseriesPoint[];
export const trend = { label: "CPU", values: [1, null, 3] } satisfies TrendSeries;

type Node = { id: string; name: string; children: Node[] };
export const treeSort = {
  sort: { key: "name", dir: "asc" },
  onSortChange: () => undefined,
} satisfies Pick<TreeDataTableProps<Node>, "sort" | "onSortChange">;
export const tree = TreeDataTable;

// components: start-only ranges, a lookup that accepts typed text, a dialog that reports progress.
export const startOnlyRange = {
  startOnly: true,
  timeEnabled: true,
  timeZone: "Europe/Berlin",
  from: "now-1h",
  to: "now",
  onApply: () => undefined,
} satisfies TimeRangeProps;
export const startOnlyFilter = { startOnly: true } satisfies Partial<FilterBarRangeProps>;
export const lookup = {
  key: "team",
  kind: "lookup",
  label: "Team",
  value: "",
  options: [{ value: "team/platform", label: "Platform" }],
  onChange: () => undefined,
  allowCustomValue: true,
} satisfies FilterBarLookupFilter;
export const filterBar = createElement(FilterBar, { filters: [lookup] });
export const confirm = {
  open: true,
  title: "Restore class?",
  onConfirm: () => undefined,
  onCancel: () => undefined,
  pending: true,
  error: "agent unreachable",
} satisfies Partial<ConfirmDialogProps>;
export const confirmDialog = ConfirmDialog;

// rpc: an error a host can retry.
export const retryable = { title: "Load failed", error: new Error("503"), onRetry: () => undefined, retrying: false } satisfies InlineErrorProps;
export const inlineError = InlineError;

// jvm: tab counts, frame actions, the patch register carried by the status, unreported collector readings.
export const section = { id: "threads", label: "Threads", count: 14, render: () => null } satisfies JvmDiagnosticsSection;
export const workspace = JvmDiagnosticsWorkspace;
export const frameActions = { frameActions: () => null } satisfies Pick<ThreadDetailProps, "frameActions"> & Pick<ThreadsSurfaceProps, "frameActions">;
export const status = { allowMutation: true, instrumentation: true, patches: [{ class: "com.example.A", loader: "app", patched: true, leaseExpiresAt: null }] } satisfies JvmStatus;
export const register = patchesFromStatus(status);
export const registerHook = useJvmPatches;
export const collectors = [{ name: "ZGC Cycles", collectionCount: null, collectionTime: null }] satisfies JvmMetrics["garbageCollectors"];
// The patch register rides on `status()`: a client has no `patches()` method any more.
export const client = { status: async () => status } satisfies Partial<JvmDiagnosticsClient>;
