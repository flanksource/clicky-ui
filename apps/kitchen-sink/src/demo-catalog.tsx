import type { ComponentType } from "react";
import { AccordionListDemo } from "./demos/AccordionListDemo";
import { SwitchersDemo } from "./demos/SwitchersDemo";
import { ButtonDemo } from "./demos/ButtonDemo";
import { IconDemo } from "./demos/IconDemo";
import { GeneratedIconsDemo } from "./demos/GeneratedIconsDemo";
import { BadgeDemo } from "./demos/BadgeDemo";
import { SymbolBadgeDemo } from "./demos/SymbolBadgeDemo";
import { AvatarDemo } from "./demos/AvatarDemo";
import { FormFieldsDemo } from "./demos/FormFieldsDemo";
import { GitPickersDemo } from "./demos/GitPickersDemo";
import { JsonSchemaFormListenersDemo } from "./demos/listeners/JsonSchemaFormListenersDemo";
import { JsonSchemaFormAnnotationsDemo } from "./demos/JsonSchemaFormAnnotationsDemo";
import { JSONPathFieldDemo } from "./demos/JSONPathFieldDemo";
import { EndpointSelectorDemo } from "./demos/EndpointSelectorDemo";
import { ConnectionLoggingPolicyDemo } from "./demos/ConnectionLoggingPolicyDemo";
import { ProgressBarDemo } from "./demos/ProgressBarDemo";
import { ProgressBarsDemo } from "./demos/ProgressBarsDemo";
import { MultiGaugeBarDemo } from './demos/MultiGaugeBarDemo';
import { WorkloadPanelDemo } from "./demos/WorkloadPanelDemo";
import { SignedDeltaBarDemo } from "./demos/SignedDeltaBarDemo";
import { JsonViewDemo } from "./demos/JsonViewDemo";
import { AnsiHtmlDemo } from "./demos/AnsiHtmlDemo";
import { ClickyDemo } from "./demos/ClickyDemo";
import { ClickyNativeDemo } from "./demos/ClickyNativeDemo";
import { CodeBlocksDemo } from "./demos/CodeBlocksDemo";
import { LogViewerDemo } from "./demos/LogViewerDemo";
import { LogsTableDemo } from "./demos/LogsTableDemo";
import { CalloutDemo } from "./demos/CalloutDemo";
import { MarkdownDemo } from "./demos/MarkdownDemo";
import { MarkdownEditorDemo } from "./demos/MarkdownEditorDemo";
import { PropertiesDemo } from "./demos/PropertiesDemo";
import { CellsDemo } from "./demos/CellsDemo";
import { TimeseriesDemo } from "./demos/TimeseriesDemo";
import { ServerTimingBadgeDemo } from "./demos/ServerTimingBadgeDemo";
import { CacheBrowserDemo } from "./demos/CacheBrowserDemo";
import { FilterBarDemo } from "./demos/FilterBarDemo";
import { FilterPillDemo } from "./demos/FilterPillDemo";
import { TimeRangeDemo } from "./demos/TimeRangeDemo";
import { DataTableDemo } from "./demos/DataTableDemo";
import { TraceLogsDemo } from "./demos/TraceLogsDemo";
import { ProcessTraceDemo } from "./demos/ProcessTraceDemo";
import { OtelTracesDemo } from "./demos/OtelTracesDemo";
import { SortableHeaderDemo } from "./demos/SortableHeaderDemo";
import { TabButtonDemo } from "./demos/TabButtonDemo";
import { TabsDemo } from "./demos/TabsDemo";
import { SectionDemo } from "./demos/SectionDemo";
import { PanelDemo } from "./demos/PanelDemo";
import { AppShellDemo } from "./demos/AppShellDemo";
import { AppShellRpcWorkbenchDemo } from "./demos/AppShellRpcWorkbenchDemo";
import { ApprovalsDemo } from "./demos/approvals/ApprovalsDemo";
import { AppSidebarDemo } from "./demos/AppSidebarDemo";
import { SplitPaneDemo } from "./demos/SplitPaneDemo";
import { TreeDemo } from "./demos/TreeDemo";
import { TreeGroupHeaderDemo } from "./demos/TreeGroupHeaderDemo";
import { HoverCardDemo } from "./demos/HoverCardDemo";
import { ModalDemo } from "./demos/ModalDemo";
import { DropdownMenuDemo } from "./demos/DropdownMenuDemo";
import { DiagnosticsDemo } from "./demos/DiagnosticsDemo";
import { ErrorWrapperDemo } from "./demos/ErrorWrapperDemo";
import { StackTraceDemo } from "./demos/StackTraceDemo";
import { QueryStepDemo } from "./demos/QueryStepDemo";
import { HarPanelDemo } from "./demos/HarPanelDemo";
import { CommandFormDemo } from "./demos/CommandFormDemo";
import { OperationDialogsDemo } from "./demos/OperationDialogsDemo";
import { EntityExplorerDemo } from "./demos/EntityExplorerDemo";
import { SegmentedControlDemo } from "./demos/SegmentedControlDemo";
import { SearchInputDemo } from "./demos/SearchInputDemo";
import { TimelineDemo } from "./demos/TimelineDemo";
import { SessionViewerDemo } from "./demos/SessionViewerDemo";
import { SessionInspectorDemo } from "./demos/SessionInspectorDemo";
import { TaskSessionDemo } from "./demos/TaskSessionDemo";
import { ToastDemo } from "./demos/ToastDemo";
import { CommentsDemo } from "./demos/CommentsDemo";
import { GavelStylingComparisonDemo } from "./demos/GavelStylingComparisonDemo";
import { HierarchicalLookupDemo } from "./demos/HierarchicalLookupDemo";
import { ProfilesDemo } from "./demos/ProfilesDemo";
import { QueryBrowserDemo } from "./demos/QueryBrowserDemo";
import { TourDemo } from "./demos/TourDemo";
import {
  type StaticIconComponent,
  UiToggleOn,
  UiSelect,
  UiSparkles,
  UiImage,
  UiTag,
  UiUserCircle,
  UiLoader,
  UiTrendUp,
  UiFileCode,
  UiJson,
  UiTerminal,
  UiListFlat,
  UiTable,
  UiGavel,
  UiListDashes,
  UiMarkdown,
  UiFilter,
  UiFunnelData,
  UiCalendar,
  UiArrowDown,
  UiPulse,
  UiChartBar,
  UiLayoutDashboard,
  UiSquare,
  UiKanban,
  UiRows,
  UiColumns,
  UiListTree,
  UiComment,
  UiDotsVertical,
  UiBug,
  UiNetwork,
  UiForm,
  UiCommand,
  UiRobotAi,
  UiClock,
} from "@flanksource/clicky-ui";

export type DemoEntry = {
  id: string;
  label: string;
  component: ComponentType;
  icon?: StaticIconComponent;
};

export type DemoGroup = {
  title: string;
  items: DemoEntry[];
};

export const DEMO_GROUPS: DemoGroup[] = [
  {
    title: "Foundations",
    items: [
      {
        id: "switchers",
        label: "Switchers",
        component: SwitchersDemo,
        icon: UiToggleOn,
      },
      { id: "button", label: "Button", component: ButtonDemo, icon: UiSelect },
      { id: "icon", label: "Icon", component: IconDemo, icon: UiSparkles },
      {
        id: "generated-icons",
        label: "Generated Icons",
        component: GeneratedIconsDemo,
        icon: UiImage,
      },
    ],
  },
  {
    title: "Display",
    items: [
      { id: "badge", label: "Badge", component: BadgeDemo, icon: UiTag },
      { id: "symbol-badge", label: "SymbolBadge", component: SymbolBadgeDemo, icon: UiFileCode },
      {
        id: "avatar",
        label: "Avatar",
        component: AvatarDemo,
        icon: UiUserCircle,
      },
      {
        id: "progress",
        label: "ProgressBar",
        component: ProgressBarDemo,
        icon: UiLoader,
      },
      {
        id: "progress-bars",
        label: "ProgressBars",
        component: ProgressBarsDemo,
        icon: UiChartBar,
      },
      { id: 'multi-gauge-bar', label: 'MultiGaugeBar', component: MultiGaugeBarDemo, icon: UiChartBar },
      { id: "workload-panel", label: "WorkloadPanel", component: WorkloadPanelDemo, icon: UiLayoutDashboard },
      {
        id: "signed-delta-bar",
        label: "SignedDeltaBar",
        component: SignedDeltaBarDemo,
        icon: UiTrendUp,
      },
      {
        id: "clicky",
        label: "Clicky",
        component: ClickyDemo,
        icon: UiSparkles,
      },
      {
        id: "clicky-native",
        label: "Clicky Native",
        component: ClickyNativeDemo,
        icon: UiSparkles,
      },
      {
        id: "code-blocks",
        label: "CodeBlocks",
        component: CodeBlocksDemo,
        icon: UiFileCode,
      },
      {
        id: "json-view",
        label: "JsonView",
        component: JsonViewDemo,
        icon: UiJson,
      },
      {
        id: "ansi-html",
        label: "AnsiHtml",
        component: AnsiHtmlDemo,
        icon: UiTerminal,
      },
      {
        id: "log-viewer",
        label: "LogViewer",
        component: LogViewerDemo,
        icon: UiListFlat,
      },
      {
        id: "logs-table",
        label: "LogsTable",
        component: LogsTableDemo,
        icon: UiTable,
      },
      {
        id: "properties",
        label: "Properties",
        component: PropertiesDemo,
        icon: UiListDashes,
      },
      {
        id: "markdown",
        label: "Markdown",
        component: MarkdownDemo,
        icon: UiMarkdown,
      },
      {
        id: "markdown-editor",
        label: "MarkdownEditor",
        component: MarkdownEditorDemo,
        icon: UiMarkdown,
      },
      {
        id: "callout",
        label: "Callout",
        component: CalloutDemo,
        icon: UiMarkdown,
      },
      {
        id: "cells",
        label: "Table cells",
        component: CellsDemo,
        icon: UiListDashes,
      },
      {
        id: "timeseries",
        label: "Timeseries",
        component: TimeseriesDemo,
        icon: UiChartBar,
      },
      {
        id: "server-timing",
        label: "Server timing",
        component: ServerTimingBadgeDemo,
        icon: UiClock,
      },
      {
        id: "cache-browser",
        label: "CacheBrowser",
        component: CacheBrowserDemo,
        icon: UiTable,
      },
    ],
  },
  {
    title: "Controls",
    items: [
      {
        id: "form-fields",
        label: "Form fields",
        component: FormFieldsDemo,
        icon: UiForm,
      },
      {
        id: "json-schema-form-listeners",
        label: "Form listeners",
        component: JsonSchemaFormListenersDemo,
        icon: UiForm,
      },
      {
        id: "json-schema-form-annotations",
        label: "Form annotations",
        component: JsonSchemaFormAnnotationsDemo,
        icon: UiListTree,
      },
      {
        id: "accordion-list",
        label: "AccordionList",
        component: AccordionListDemo,
        icon: UiRows,
      },
      {
        id: "hierarchical-lookup",
        label: "Hierarchical lookup",
        component: HierarchicalLookupDemo,
        icon: UiListTree,
      },
      {
        id: "json-path-field",
        label: "JSONPathField",
        component: JSONPathFieldDemo,
        icon: UiListTree,
      },
      {
        id: "endpoint-selector",
        label: "EndpointSelector",
        component: EndpointSelectorDemo,
        icon: UiNetwork,
      },
      {
        id: "connection-logging-policy",
        label: "Connection logging",
        component: ConnectionLoggingPolicyDemo,
        icon: UiNetwork,
      },
      {
        id: "filter-bar",
        label: "FilterBar / MultiSelect",
        component: FilterBarDemo,
        icon: UiFilter,
      },
      {
        id: "filter-pill",
        label: "FilterPill",
        component: FilterPillDemo,
        icon: UiFunnelData,
      },
      {
        id: "time-range",
        label: "TimeRange / DateField",
        component: TimeRangeDemo,
        icon: UiCalendar,
      },
      {
        id: "sortable",
        label: "SortableHeader",
        component: SortableHeaderDemo,
        icon: UiArrowDown,
      },
      {
        id: "data-table",
        label: "DataTable",
        component: DataTableDemo,
        icon: UiTable,
      },
      {
        id: "git-pickers",
        label: "Git pickers",
        component: GitPickersDemo,
        icon: UiTable,
      },
      {
        id: "approvals",
        label: "Approvals",
        component: ApprovalsDemo,
        icon: UiGavel,
      },
      {
        id: "otel-traces",
        label: "OpenTelemetry traces",
        component: OtelTracesDemo,
      },
      {
        id: "trace-logs",
        label: "Trace logs",
        component: TraceLogsDemo,
        icon: UiPulse,
      },
      {
        id: "process-trace",
        label: "Process trace",
        component: ProcessTraceDemo,
        icon: UiPulse,
      },
      {
        id: "tab-gauge",
        label: "Tabs & Gauges",
        component: TabButtonDemo,
        icon: UiChartBar,
      },
    ],
  },
  {
    title: "Layout",
    items: [
      {
        id: "app-shell",
        label: "AppShell",
        component: AppShellDemo,
        icon: UiLayoutDashboard,
      },
      {
        id: "app-shell-rpc-workbench",
        label: "AppShell + RPC table",
        component: AppShellRpcWorkbenchDemo,
        icon: UiLayoutDashboard,
      },
      {
        id: "app-sidebar",
        label: "AppSidebar",
        component: AppSidebarDemo,
        icon: UiListTree,
      },
      { id: "panel", label: "Panel", component: PanelDemo, icon: UiSquare },
      { id: "tabs", label: "Tabs", component: TabsDemo, icon: UiKanban },
      { id: "section", label: "Section", component: SectionDemo, icon: UiRows },
      {
        id: "split-pane",
        label: "SplitPane",
        component: SplitPaneDemo,
        icon: UiColumns,
      },
      { id: "tree", label: "Tree", component: TreeDemo, icon: UiListTree },
      {
        id: "tree-group",
        label: "TreeGroupHeader",
        component: TreeGroupHeaderDemo,
        icon: UiListTree,
      },
    ],
  },
  {
    title: "Overlay",
    items: [
      {
        id: "hover-card",
        label: "HoverCard",
        component: HoverCardDemo,
        icon: UiComment,
      },
      { id: "modal", label: "Modal", component: ModalDemo, icon: UiSquare },
      {
        id: "dropdown-menu",
        label: "DropdownMenu",
        component: DropdownMenuDemo,
        icon: UiDotsVertical,
      },
      {
        id: "tour",
        label: "Tour",
        component: TourDemo,
        icon: UiSparkles,
      },
    ],
  },
  {
    title: "Comments",
    items: [
      {
        id: "comments",
        label: "Comments",
        component: CommentsDemo,
        icon: UiComment,
      },
    ],
  },
  {
    title: "Diagnostics",
    items: [
      {
        id: "error-wrapper",
        label: "ErrorWrapper",
        component: ErrorWrapperDemo,
        icon: UiBug,
      },
      {
        id: "diagnostics",
        label: "Process & Stack",
        component: DiagnosticsDemo,
        icon: UiBug,
      },
      {
        id: "stacktrace",
        label: "StackTrace",
        component: StackTraceDemo,
        icon: UiBug,
      },
      {
        id: "query-step",
        label: "Query step session",
        component: QueryStepDemo,
        icon: UiBug,
      },
      {
        id: "har-panel",
        label: "HarPanel",
        component: HarPanelDemo,
        icon: UiNetwork,
      },
    ],
  },
  {
    title: "Clicky-RPC",
    items: [
      {
        id: "query-browser",
        label: "QueryBrowser",
        component: QueryBrowserDemo,
        icon: UiTerminal,
      },
      {
        id: "profiles",
        label: "Profiles",
        component: ProfilesDemo,
        icon: UiListTree,
      },
      {
        id: "command-form",
        label: "CommandForm",
        component: CommandFormDemo,
        icon: UiForm,
      },
      {
        id: "operation-dialogs",
        label: "OperationDialogs",
        component: OperationDialogsDemo,
        icon: UiCommand,
      },
      {
        id: "operation-explorer",
        label: "OperationCatalog",
        component: EntityExplorerDemo,
        icon: UiTerminal,
      },
    ],
  },
  {
    title: "Gavel",
    items: [
      {
        id: "segmented-control",
        label: "SegmentedControl",
        component: SegmentedControlDemo,
      },
      { id: "search-input", label: "SearchInput", component: SearchInputDemo },
      { id: "timeline", label: "Timeline", component: TimelineDemo },
      {
        id: "session-viewer",
        label: "SessionViewer",
        component: SessionViewerDemo,
      },
      {
        id: "session-inspector",
        label: "SessionInspector",
        component: SessionInspectorDemo,
        icon: UiRobotAi,
      },
      {
        id: "task-session",
        label: "TaskProgress session",
        component: TaskSessionDemo,
        icon: UiRobotAi,
      },
      { id: "toast", label: "Toast", component: ToastDemo },
      {
        id: "gavel-styling-comparison",
        label: "Styling comparison",
        component: GavelStylingComparisonDemo,
      },
    ],
  },
];

export const DEFAULT_DEMO_ID = DEMO_GROUPS[0]?.items[0]?.id ?? "switchers";

export const DEMO_ENTRIES = DEMO_GROUPS.flatMap((group) => group.items);

export function findDemoEntry(id: string | null | undefined) {
  if (!id) return undefined;
  return DEMO_ENTRIES.find((item) => item.id === id);
}

export function findDemoGroup(id: string | null | undefined) {
  if (!id) return undefined;
  return DEMO_GROUPS.find((group) =>
    group.items.some((item) => item.id === id),
  );
}
