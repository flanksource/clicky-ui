import { useMemo, useState, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { SessionInspectorPanel } from "./SessionInspector.panels";
import { PinnedComposer } from "./SessionInspector.composer-slot";
import { SessionInspectorHeader } from "./SessionInspector.summary";
import { CompactSessionInspectorToolbar } from "./SessionInspector.compact";
import { InspectorTabs } from "./SessionInspector.tabs";
import {
  hasStructuredOutput,
  inspectorTabs,
  type SessionInspectorTab,
} from "./SessionInspector.tabs.model";
import { SessionTranscript } from "./SessionInspector.transcript";
import { Button } from "../../components/button";
import {
  hierarchyTurnCounts,
  isSessionCollectionInput,
  type SessionCollectionInput,
  type SessionCollectionItem,
  type SessionInspectorInput,
} from "./SessionInspector.collection";
import {
  SessionHierarchyPicker,
  SessionHierarchyTree,
} from "./SessionInspector.hierarchy";
import { useSessionHierarchy } from "./SessionInspector.hierarchy-state";
import { type ApprovalResolveHandler } from "./SessionInspector.approvals-model";
import { LegacySessionInspector } from "./SessionInspector.legacy";
import { useInspectorTab } from "./SessionInspector.tab-state";
import {
  useHostTabs,
  withHostTabs,
  type SessionInspectorHostTab,
} from "./SessionInspector.host-tabs";
import {
  useRemoteCollection,
  useRemoteSession,
  useReportLoadState,
  type SessionInspectorLoadState,
} from "./SessionInspector.remote";
import { RemoteSessionStatus } from "./SessionInspector.remote-view";
import type { SessionFeedSubscription } from "./session-feed";
import type { SessionViewerProps } from "./SessionViewer";
import {
  getSessionMetadata,
  type SessionInput,
  type SessionMetadataSummary,
} from "./SessionViewer.model";
import type { UnifiedSessionInput } from "./SessionViewer.unified";

export type { SessionInspectorTab } from "./SessionInspector.tabs.model";
export type { SessionInspectorHostTab } from "./SessionInspector.host-tabs";

/**
 * Either an in-memory `session` or a session URL `src` (never both — the
 * types forbid it and the component throws). With `src` the inspector fetches
 * the session and follows it while it is live; see `SessionInput` for the URL
 * contract. `follow` forces (`true`) or suppresses (`false`) the live stream
 * for `src` and for collection items that carry `src`. With `feed` the live
 * changes come from the host (a shared task stream, say) rather than a follow
 * EventSource the inspector opens itself.
 */
export type SessionInspectorProps = SessionInspectorOptions &
  (
    | { session: SessionInspectorInput; src?: never; follow?: boolean; feed?: never }
    | { src: string; session?: never; follow?: boolean; feed?: SessionFeedSubscription }
  );

export interface SessionInspectorOptions {
  className?: string;
  /** Compact keeps tabs, runtime context, host actions, and session options on one line. */
  layout?: "default" | "compact";
  /** Runtime metadata to display in the compact context bar. Defaults to session metadata. */
  metadata?: SessionMetadataSummary;
  /** Host controls rendered before Session options in the compact toolbar. */
  toolbarActions?: ReactNode;
  /** Host views listed after the inspector's tabs in the compact toolbar. */
  hostTabs?: readonly SessionInspectorHostTab[];
  defaultTab?: SessionInspectorTab;
  /** Controlled active tab (e.g. from the URL); pair with `onTabChange`. */
  tab?: SessionInspectorTab;
  onTabChange?: (tab: SessionInspectorTab) => void;
  /** Controlled session-level selection of a session collection; `[]` selects
   *  nothing. Omit to start from the collection's defaults. */
  selectedSessionIds?: readonly string[];
  onSelectedSessionIdsChange?: (ids: string[]) => void;
  transcriptProps?: Omit<SessionViewerProps, "session">;
  renderSessionActions?: (item: SessionCollectionItem) => ReactNode;
  /** Receives edits made in the Plan tab. The inspector also keeps the draft visible locally. */
  onPlanChange?: (content: string) => void;
  /** Resolves one pending tool approval from the Approvals tab. Omitted, the
   *  tab still lists pending requests but renders no Approve/Deny controls. */
  onResolveApproval?: ApprovalResolveHandler;
  composer?: ReactNode;
  /** With `src`, or a collection whose current item loads from `src`: fires on
   *  the initial load result (`loading`, then `ready` or `error`) and when the
   *  follow stream later sends a terminal error frame. Never fires for an
   *  in-memory session. */
  onLoadStateChange?: (state: SessionInspectorLoadState) => void;
}

export function SessionInspector({
  session,
  src,
  follow,
  feed,
  className,
  onLoadStateChange,
  ...options
}: SessionInspectorProps) {
  if (session !== undefined && src !== undefined) {
    throw new Error(
      "SessionInspector takes either `session` or `src`, not both",
    );
  }
  if (session === undefined && src === undefined) {
    throw new Error("SessionInspector requires a `session` or a `src`");
  }
  const followOptions = follow === undefined ? {} : { follow };
  const remote = useRemoteSession(src, {
    ...followOptions,
    ...(feed ? { feed } : {}),
  });
  const collection =
    session !== undefined && isSessionCollectionInput(session)
      ? session
      : undefined;
  const remoteCollection = useRemoteCollection(collection, followOptions);
  const status = src !== undefined ? remote : remoteCollection;
  const currentItem = collection?.sessions.find(
    (item) => item.id === collection.currentSessionId,
  );
  useReportLoadState({
    state: status,
    enabled:
      src !== undefined ||
      (currentItem?.session === undefined && currentItem?.src !== undefined),
    onChange: onLoadStateChange,
  });
  const resolved: SessionInspectorInput | undefined =
    src !== undefined
      ? remote.session
      : collection
        ? remoteCollection.collection
        : session;

  // A URL-backed transcript pages older history in as the reader scrolls up.
  const viewOptions =
    src !== undefined && (remote.hasOlder || remote.loadingOlder)
      ? {
          ...options,
          transcriptProps: {
            ...options.transcriptProps,
            onReachStart: () => void remote.loadOlder(),
            loadingOlder: remote.loadingOlder === true,
          },
        }
      : options;

  // A URL-backed inspector always renders inside the status wrapper, so an
  // error arriving mid-follow adds the alert without remounting the view.
  const remoteBacked =
    src !== undefined ||
    (collection !== undefined && remoteCollection.collection !== collection);
  if (resolved && !remoteBacked) {
    return (
      <SessionInspectorView
        session={resolved}
        {...followOptions}
        {...options}
        {...(className ? { className } : {})}
      />
    );
  }
  return (
    <RemoteSessionStatus
      loading={status.loading}
      {...(status.error ? { error: status.error } : {})}
      {...(className ? { className } : {})}
      {...(options.composer ? { composer: options.composer } : {})}
    >
      {resolved ? (
        <SessionInspectorView
          session={resolved}
          {...followOptions}
          {...viewOptions}
        />
      ) : null}
    </RemoteSessionStatus>
  );
}

function SessionInspectorView({
  session,
  follow,
  className,
  defaultTab = "transcript",
  tab,
  onTabChange,
  selectedSessionIds,
  onSelectedSessionIdsChange,
  transcriptProps,
  renderSessionActions,
  onPlanChange,
  onResolveApproval,
  composer,
  layout = "default",
  metadata,
  toolbarActions,
  hostTabs,
}: SessionInspectorOptions & {
  session: SessionInspectorInput;
  follow?: boolean;
}) {
  const detail = useMemo(
    () =>
      isSessionCollectionInput(session) ? undefined : asUnifiedSession(session),
    [session],
  );
  const collection = useMemo(
    () =>
      isSessionCollectionInput(session)
        ? session
        : detail
          ? singleSessionCollection(detail)
          : undefined,
    [detail, session],
  );

  const tabProps = {
    ...(tab ? { tab } : {}),
    ...(onTabChange ? { onTabChange } : {}),
  };

  if (collection) {
    const optionalProps = {
      ...tabProps,
      ...(follow === undefined ? {} : { follow }),
      ...(selectedSessionIds ? { selectedSessionIds } : {}),
      ...(onSelectedSessionIdsChange ? { onSelectedSessionIdsChange } : {}),
      ...(className ? { className } : {}),
      ...(transcriptProps ? { transcriptProps } : {}),
      ...(renderSessionActions ? { renderSessionActions } : {}),
      ...(onPlanChange ? { onPlanChange } : {}),
      ...(onResolveApproval ? { onResolveApproval } : {}),
      ...(composer ? { composer } : {}),
      ...(layout === "compact" ? { layout } : {}),
      ...(metadata ? { metadata } : {}),
      ...(toolbarActions ? { toolbarActions } : {}),
      ...(hostTabs ? { hostTabs } : {}),
    };
    return (
      <CollectionSessionInspector
        collection={collection}
        defaultTab={defaultTab}
        {...optionalProps}
      />
    );
  }

  return (
    <LegacySessionInspector
      session={session as SessionInput}
      defaultTab={defaultTab}
      {...tabProps}
      {...(className ? { className } : {})}
      {...(transcriptProps ? { transcriptProps } : {})}
      {...(composer ? { composer } : {})}
      {...(layout === "compact" ? { layout } : {})}
      {...(metadata ? { metadata } : {})}
      {...(toolbarActions ? { toolbarActions } : {})}
      {...(hostTabs ? { hostTabs } : {})}
    />
  );
}

function CollectionSessionInspector({
  collection,
  follow,
  className,
  defaultTab = "transcript",
  tab: controlledTab,
  onTabChange,
  selectedSessionIds,
  onSelectedSessionIdsChange,
  transcriptProps,
  renderSessionActions,
  onPlanChange,
  onResolveApproval,
  composer,
  layout = "default",
  metadata,
  toolbarActions,
  hostTabs,
}: SessionInspectorOptions & {
  collection: SessionCollectionInput;
  follow?: boolean;
}) {
  const hierarchy = useSessionHierarchy(collection, {
    ...(selectedSessionIds ? { selectedSessionIds } : {}),
    ...(onSelectedSessionIdsChange ? { onSelectedSessionIdsChange } : {}),
    ...(follow === undefined ? {} : { follow }),
  });
  const compact = layout === "compact";
  const host = useHostTabs(hostTabs, compact);
  const [menuHost, setMenuHost] = useState<HTMLSpanElement | null>(null);
  const outputVisible = hasStructuredOutput(hierarchy.current);
  const [tab, setTab] = useInspectorTab(
    defaultTab,
    outputVisible,
    controlledTab,
    onTabChange,
  );
  const transcriptClassName = cn("h-full", transcriptProps?.className);
  const turns = hierarchyTurnCounts(hierarchy.roots, hierarchy.checked);
  const emptyState =
    turns.total > turns.selected ? (
      <div className="flex flex-col items-center gap-density-2">
        <span>
          No session activity in the selected turns ({turns.selected} of{" "}
          {turns.total} {turns.total === 1 ? "turn" : "turns"} selected).
        </span>
        <Button size="sm" variant="outline" onClick={hierarchy.selectAll}>
          Show activity from all {turns.total}{" "}
          {turns.total === 1 ? "turn" : "turns"}
        </Button>
      </div>
    ) : turns.total > 0 ? (
      `No session activity across ${turns.total} ${turns.total === 1 ? "turn" : "turns"}.`
    ) : undefined;
  const panelDetail =
    tab === "costs" || tab === "verification"
      ? hierarchy.filtered
      : hierarchy.current;
  const compactMetadata = metadata ?? getSessionMetadata(hierarchy.current);
  const compactTabs = inspectorTabs(
    outputVisible,
    hierarchy.current,
    hierarchy.filtered,
  );
  const compactMenuHeader = (
    <div className="w-[min(38rem,calc(100vw-4rem))]">
      <p className="px-1 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Session content
      </p>
      <SessionHierarchyTree
        collection={collection}
        state={hierarchy}
        {...(renderSessionActions ? { renderSessionActions } : {})}
        className="h-[min(32rem,52vh)]"
      />
      {transcriptProps?.menuHeader ? (
        <div className="mt-1 border-t border-border pt-1">
          {transcriptProps.menuHeader}
        </div>
      ) : null}
    </div>
  );
  const compactTranscriptProps = compact
    ? {
        ...transcriptProps,
        menuContainer: menuHost,
        menuHeader: compactMenuHeader,
        showMenu: menuHost !== null && transcriptProps?.showMenu !== false,
      }
    : transcriptProps;

  return (
    <div
      className={cn(
        "flex h-full min-h-0 w-full max-w-full flex-col overflow-hidden bg-background text-sm",
        compact
          ? "@container rounded-none border-0 shadow-none"
          : "rounded-xl border border-border shadow-sm",
        className,
      )}
    >
      {compact ? (
        <CompactSessionInspectorToolbar
          tabs={withHostTabs(compactTabs, host.items)}
          activeTab={host.active?.id ?? tab}
          onSelect={(next) => {
            if (!host.select(next)) setTab(next as SessionInspectorTab);
          }}
          onMenuHost={setMenuHost}
          {...(compactMetadata ? { metadata: compactMetadata } : {})}
          {...(toolbarActions ? { toolbarActions } : {})}
        />
      ) : (
        <>
          <SessionInspectorHeader session={hierarchy.current} />
          <div
            role="toolbar"
            aria-label="Session content controls"
            className="flex shrink-0 justify-start border-b border-border px-density-2 py-density-2"
          >
            <SessionHierarchyPicker
              collection={collection}
              state={hierarchy}
              {...(renderSessionActions ? { renderSessionActions } : {})}
            />
          </div>
          <InspectorTabs tab={tab} tabs={compactTabs} onSelect={setTab} />
        </>
      )}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {compact ? (
          <>
            <div
              className={cn(
                "min-h-0 flex-1 overflow-hidden",
                (host.active || tab !== "transcript") && "hidden",
              )}
            >
              <SessionTranscript
                session={hierarchy.filtered}
                viewerProps={{
                  ...compactTranscriptProps,
                  className: transcriptClassName,
                  ...(emptyState ? { emptyState } : {}),
                }}
              />
            </div>
            {host.active ? (
              <div className="flex min-h-0 flex-1 flex-col overflow-auto">
                {host.active.content}
              </div>
            ) : tab !== "transcript" ? (
              <div className="min-h-0 flex-1 overflow-auto p-density-4">
                <SessionInspectorPanel
                  tab={tab}
                  detail={panelDetail}
                  session={hierarchy.current}
                  {...(onPlanChange ? { onPlanChange } : {})}
                  {...(onResolveApproval ? { onResolveApproval } : {})}
                />
              </div>
            ) : null}
          </>
        ) : (
          <div
            className={cn(
              "min-h-0 flex-1",
              tab === "transcript"
                ? "overflow-hidden"
                : "overflow-auto p-density-4",
            )}
          >
            {tab === "transcript" ? (
              <SessionTranscript
                session={hierarchy.filtered}
                viewerProps={{
                  ...transcriptProps,
                  className: transcriptClassName,
                  ...(emptyState ? { emptyState } : {}),
                }}
              />
            ) : (
              <SessionInspectorPanel
                tab={tab}
                detail={panelDetail}
                session={hierarchy.current}
                {...(onPlanChange ? { onPlanChange } : {})}
                {...(onResolveApproval ? { onResolveApproval } : {})}
              />
            )}
          </div>
        )}
      </main>
      {composer ? <PinnedComposer>{composer}</PinnedComposer> : null}
    </div>
  );
}

function singleSessionCollection(
  session: UnifiedSessionInput,
): SessionCollectionInput {
  const id = session.id || "session";
  return {
    kind: "session-collection",
    id,
    currentSessionId: id,
    sessions: [{ id, session }],
  };
}

function asUnifiedSession(
  session: SessionInput,
): UnifiedSessionInput | undefined {
  if (typeof session !== "object" || session === null || Array.isArray(session))
    return undefined;
  return session as UnifiedSessionInput;
}
