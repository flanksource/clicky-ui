export * from "./rpc/SqlServerTraceView";
export * from "./rpc/sqlTrace";
export * from "./rpc/SqlQueryPlan";
export * from "./rpc/showplan";
export {
  OperationCatalog,
  type OperationCatalogProps,
} from "./rpc/OperationCatalog";
export type {
  OperationCatalogRowSelection,
  OperationCatalogRowSelectionContext,
  OperationCatalogRowSelectionMode,
  OperationCatalogUnavailableRows,
} from "./rpc/operationCatalogRowSelection";
export {
  OperationEntityPicker,
  type OperationEntityPickerProps,
} from "./rpc/OperationEntityPicker";
export {
  SESSIONS_SURFACE_KEY,
  SessionsCatalog,
  type SessionsCatalogProps,
} from "./rpc/SessionsCatalog";
export {
  SessionHeader,
  type SessionConfirmRenderArgs,
  type SessionHeaderProps,
} from "./rpc/SessionHeader";
export {
  SESSION_POLL_MS,
  useSession,
  type SessionAction,
  type UseSessionOptions,
  type UseSessionResult,
} from "./rpc/useSession";
export {
  SESSION_STATES,
  isSessionTerminal,
  parseSessionInfo,
  sessionDurationParam,
  sessionParamsDurationMs,
  type SessionInfo,
  type SessionMetadata,
  type SessionOwner,
  type SessionProfileKind,
  type SessionRole,
  type SessionState,
  type SessionStoreLocation,
  type SessionStreamRef,
} from "./rpc/sessionTypes";
export {
  DEFAULT_SESSION_DURATION_PRESETS_MS,
  formatSessionCountdown,
  formatSessionDuration,
  formatSessionStoreLocation,
  sessionControls,
  type SessionControls,
} from "./rpc/sessionHeaderModel";
// Re-exported so a host that renders OperationCatalog/EntityExplorerApp
// needs no `@tanstack/react-query` dependency of its own — every rpc query
// hook here (useOperations, useOperationPages, ...) already requires one
// instance to be provided somewhere above it, and this is that instance's
// single real source in clicky-ui's own dependency graph.
export { QueryClient, QueryClientProvider } from "@tanstack/react-query";
export {
  EntityExplorerApp,
  type EntityExplorerAppProps,
  type ExplorerPage,
  type SurfaceActionLabels,
} from "./rpc/EntityExplorerApp";
export { ExplorerNavPortal, type ExplorerNavPortalProps } from "./rpc/ExplorerNav";
export { EntitySurface, type EntitySurfaceProps } from "./rpc/EntitySurface";
export {
  ACCEPT_OPTIONS,
  VIEW_OPTIONS,
  type AcceptOption,
  type AcceptValue,
} from "./rpc/accept-options";
export {
  SchemaActionForm,
  type SchemaActionFormProps,
  type FormActionContext,
  type FormActionsRenderer,
  type SchemaActionFormSlots,
} from "./rpc/SchemaActionForm";
export { useOperationLookupFetcher } from "./rpc/operationLookupFetcher";
export { lookupNodePresentation } from "./rpc/lookupOptionPresentation";
export {
  CommandForm,
  type CommandFormProps,
  type CommandFormSubmission,
} from "./rpc/CommandForm";
export {
  normalizeParameters,
  pathParamNames,
  submitValue,
} from "./rpc/command-form-utils";
export { CommandOutput, type CommandOutputProps } from "./rpc/CommandOutput";
export { FilterForm, type FilterFormProps } from "./rpc/FilterForm";
export { InlineError, type InlineErrorProps } from "./rpc/InlineError";
export {
  OperationArgsForm,
  type OperationArgs,
  type OperationArgsFormProps,
} from "./rpc/OperationArgsForm";
export {
  OperationActionDialog,
  type OperationActionDialogProps,
} from "./rpc/OperationActionDialog";
export {
  OperationPicker,
  type OperationPickerProps,
} from "./rpc/OperationPicker";
export {
  OperationScheduleDialog,
  type OperationScheduleDialogProps,
} from "./rpc/OperationScheduleDialog";
export { OperationSchedules } from "./rpc/OperationSchedules";
export { schedulableOperations } from "./rpc/operation-schedule-model";
export type {
  OperationSchedule,
  OperationScheduleCLI,
  OperationScheduleInput,
  OperationScheduleRunInput,
  OperationSchedulesProps,
} from "./rpc/operation-schedule-types";
export {
  OperationActionBar,
  type OperationActionBarProps,
} from "./rpc/OperationActionBar";
export {
  OperationEntityPage,
  type OperationEntityPageProps,
  type EntityDetailBodyRenderContext,
  type EntityDetailBodyRenderer,
  type EntityDetailHeaderRenderContext,
  type EntityDetailHeaderRenderer,
} from "./rpc/OperationEntityPage";
export {
  OperationEntityContextPicker,
  type OperationEntityContextPickerProps,
  type EntityContextSurfaceFilter,
  type EntityContextSurfaceText,
  type EntityContextSurfaceIcon,
  type EntityContextSurfaceColor,
  type EntityContextGroupIcon,
  type EntityContextGroupColor,
  type EntityContextSurfaceRenderer,
  type EntityContextSurfaceRenderContext,
} from "./rpc/OperationEntityContextPicker";
export {
  entityContextItemID,
  clickyRowRecord,
  contextItemFromEntityRow,
  contextPaletteGroups,
  parseContextScope,
  type EntityContextExtraSource,
  type ContextPaletteSource,
  type ContextPaletteSelection,
  type ContextPaletteGroupsInput,
} from "./rpc/OperationEntityContextPicker.model";
export {
  cacheContextQuery,
  cacheContextItem,
  type EntityContextCacheResource,
} from "./rpc/OperationEntityContextCache";
export {
  OperationCommandPage,
  type OperationCommandPageProps,
} from "./rpc/OperationCommandPage";
export {
  OperationResultView,
  type OperationResultViewProps,
  type OperationResultFilterConfig,
  type ResultRenderer,
  type ResultRenderContext,
} from "./rpc/OperationResultView";
export {
  EndpointList,
  type EndpointListProps,
  type RenderLink,
  type RenderLinkArgs,
} from "./rpc/EndpointList";
export {
  useOpenAPI,
  useOperations,
  useOperationById,
  type OperationsApiClient,
} from "./rpc/useOperations";
export {
  createOperationsApiClient,
  OperationsApiClientError,
  type CreateOperationsApiClientOptions,
  type OperationApiClientContext,
  type OperationDefaultParams,
  type OperationHeadersProvider,
  type SharedOperationsApiClient,
} from "./rpc/apiClient";
export {
  filterOperationsByDomain,
  findDetailEndpoint,
  findListEndpoint,
  normalizeRows,
  parseJsonBody,
} from "./rpc/classify";
export {
  getClickySurfaces,
  findSurfaceListOperation,
  makeSurfaceDefinition,
} from "./rpc/clickyMetadata";
export { buildCommandHref, withBasePath } from "./rpc/commandHref";
export {
  type RouterAdapter,
  useRouter,
  useBrowserRouter,
  useMemoryRouter,
} from "./rpc/router";
export { RouterProvider } from "./rpc/RouterProvider";
export {
  type ClickyOperationMeta,
  type ClickyFilterShape,
  type ClickyParameterLookup,
  type ClickySpecMeta,
  type ClickySurface,
  isPositionalParam,
  type DomainDefinition,
  type ExecutionRequest,
  type ExecutionResponse,
  type OpenAPIOperation,
  type OperationLookupBadge,
  type OperationLookupFilter,
  type OperationLookupNode,
  type OperationLookupFilterType,
  type OperationLookupResponse,
  type OperationRequestValues,
  type OpenAPIParameter,
  type OpenAPISchema,
  type OpenAPISpec,
  type ResolvedOperation,
} from "./rpc/types";
