import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useLatest } from "../../hooks/use-latest";
import {
  useEventSourceFactory,
  type EventSourceFactory,
  type EventSourceLike,
} from "../../hooks/event-source";
import type {
  SessionFeedSubscription,
  SessionFollowState,
} from "./session-feed";
import type { SessionCollectionInput } from "./SessionInspector.collection-types";
import type {
  SessionUIMessage,
  UnifiedSessionInput,
} from "./SessionViewer.unified";

// SessionInspector.remote loads a session from a URL and follows it live,
// asking only for the transcript's tail. The contract (captain
// `SessionHandler`):
//   GET {src}?tail=N  Accept: application/json → one UnifiedSessionInput with
//              the newest N messages, and `window` (the full counts) when older
//              ones were left out; a non-2xx body is `{error, …}` JSON or plain
//              text, surfaced verbatim.
//   GET {src}?before=<id>&limit=N → the N messages ahead of <id>: one page of
//              history, loaded on demand (`loadOlder`) and prepended.
//   GET {src}?follow=1&after=<id> (SSE) → `entry` frames for the messages
//              after <id> and every later change (one SessionUIMessage, upserted
//              by id), `state` frames ({revision, lifecycleStatus,
//              activityState, facets}), `error` frames ({error}) and `: ping`
//              comments. The server closes the stream once the session is
//              terminal.
// A legacy `state` frame with a higher revision or a change of aggregate
// facets (plan, approvals, files, …) refetches the tail and merges it into the
// messages already held; entries streamed while it was in flight stay merged
// on top. `facets` is an opaque
// fingerprint of the non-message session facets (plan, todos, files, approval
// requests): the first frame's value is the baseline (no refetch from it
// alone), and any later frame whose `facets` differs from the last one seen
// also triggers a refetch, independently of `revision`.
//
// A host that already receives these frames elsewhere (a task stream that
// multiplexes them) passes a `feed` instead: the same entry/state/error
// handling runs, fed by the subscription rather than an EventSource. Its
// frames carry only what happens after they start, so the feed is subscribed
// before the first read and entries that land while it is in flight are merged
// into the result.

export type { SessionFollowState } from "./session-feed";

export const TERMINAL_SESSION_LIFECYCLES = [
  "succeeded",
  "partial",
  "failed",
  "cancelled",
  "interrupted",
  "completed",
] as const;

export function isTerminalSessionLifecycle(status: string | undefined) {
  return (
    status !== undefined &&
    (TERMINAL_SESSION_LIFECYCLES as readonly string[]).includes(status)
  );
}

/** Messages asked for by the first read and by each page of history. */
export const DEFAULT_SESSION_PAGE_SIZE = 100;

export interface RemoteSessionOptions {
  /** Force (`true`) or suppress (`false`) the live stream. By default a
   *  session follows only while it reports a non-terminal `lifecycleStatus`;
   *  a session that reports none is not followed. */
  follow?: boolean;
  /** Messages per read: the first read's `tail` and each history page's
   *  `limit`. Defaults to DEFAULT_SESSION_PAGE_SIZE. */
  pageSize?: number;
  /** Live changes supplied by the host. When given, no EventSource is opened:
   *  the feed is subscribed while the session is followed (see `follow`) and
   *  `eventSourceFactory` is not used. */
  feed?: SessionFeedSubscription;
}

export interface RemoteSessionState {
  session?: UnifiedSessionInput;
  error?: string;
  loading: boolean;
  /** Older messages exist that `loadOlder` has not fetched yet. */
  hasOlder?: boolean;
  /** A `loadOlder` page is in flight. */
  loadingOlder?: boolean;
}

export interface RemoteSessionHandle {
  /** Settles with the first fetched session, or rejects with the load error
   *  (which `onChange` has already reported as `error`). */
  loaded: Promise<UnifiedSessionInput>;
  /** Fetches the page of history before the oldest message held and
   *  prepends it; a no-op while one is in flight or nothing older remains. */
  loadOlder: () => Promise<void>;
  close: () => void;
}

/** `src` with `params` set in its query (replacing any of the same name),
 *  keeping any fragment last. */
export function sessionUrl(src: string, params: Record<string, string | number>) {
  const hashAt = src.indexOf("#");
  const base = hashAt === -1 ? src : src.slice(0, hashAt);
  const hash = hashAt === -1 ? "" : src.slice(hashAt);
  const queryAt = base.indexOf("?");
  const query = new URLSearchParams(queryAt === -1 ? "" : base.slice(queryAt + 1));
  for (const [name, value] of Object.entries(params)) query.set(name, String(value));
  return `${queryAt === -1 ? base : base.slice(0, queryAt)}?${query}${hash}`;
}

export async function fetchRemoteSession(
  src: string,
  signal?: AbortSignal,
  checkpoint?: (cursor: string | null) => void,
): Promise<UnifiedSessionInput> {
  const response = await fetch(src, {
    headers: { Accept: "application/json", ...(checkpoint ? { "X-Change-Checkpoint": "1" } : {}) },
    ...(signal ? { signal } : {}),
  });
  const body = await response.text();
  if (!response.ok) {
    throw new Error(
      `Failed to load session ${src} (HTTP ${response.status}): ${errorDetail(body)}`,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch (cause) {
    throw new Error(
      `Session ${src} returned invalid JSON (${String(cause)}): ${body.slice(0, 200)}`,
    );
  }
  if (!isRecord(parsed)) {
    throw new Error(
      `Session ${src} returned ${Array.isArray(parsed) ? "an array" : String(parsed)}, expected a session object`,
    );
  }
  checkpoint?.(response.headers.get("X-Change-Cursor"));
  return parsed as UnifiedSessionInput;
}

/** Upserts messages by id: a known id is replaced in place, a new one appended.
 *  Placeholders stand in for a transcript that does not exist yet; the first
 *  real message replaces them all, since its ids never match theirs. */
export function mergeSessionMessages(
  base: readonly SessionUIMessage[] | undefined,
  incoming: readonly SessionUIMessage[],
): SessionUIMessage[] {
  const real = incoming.some((message) => !message.placeholder);
  const merged = (base ?? []).filter((message) => !(real && message.placeholder));
  for (const message of incoming) {
    const index = merged.findIndex((existing) => existing.id === message.id);
    if (index === -1) merged.push(message);
    else merged[index] = message;
  }
  return merged;
}

/** Fetches `src`, then follows it when wanted, reporting every change through
 *  `onChange`. Nothing is reported after `close()`. */
export function openRemoteSession(
  src: string,
  {
    follow,
    pageSize = DEFAULT_SESSION_PAGE_SIZE,
    feed,
    eventSourceFactory,
    onChange,
    initial,
  }: RemoteSessionOptions & {
    eventSourceFactory: EventSourceFactory;
    onChange: (state: RemoteSessionState, transition?: "clear") => void;
    /** The transcript a previous handle for the same `src` already held; the
     *  first read merges into it instead of starting from nothing. */
    initial?: RemoteSessionState | undefined;
  },
): RemoteSessionHandle {
  let url = sessionUrl(src, { follow: 1 });
  let olderPage: Promise<void> | undefined;
  let pageError: string | undefined;
  const aborter = new AbortController();
  const streamed = new Map<string, { message: SessionUIMessage; seq: number }>();
  let closed = false;
  let source: EventSourceLike | undefined;
  let unsubscribeFeed: (() => void) | undefined;
  let state: RemoteSessionState = initial ?? { loading: true };
  let revision: number | undefined;
  let facets: string | undefined;
  let checkpoint: string | null = null;
  let resetWithoutData = false;
  let seq = 0;
  let stateSeq = 0;
  let generation = 0;
  let historyGeneration = 0;

  const emit = (next: RemoteSessionState, transition?: "clear") => {
    if (closed) return;
    state = next;
    onChange(next, transition);
  };
  const stopFollowing = () => {
    source?.close();
    source = undefined;
    unsubscribeFeed?.();
    unsubscribeFeed = undefined;
  };
  const origin = () => (feed ? `the session feed for ${src}` : url);
  const fail = (message: string) => {
    stopFollowing();
    emit({ ...state, loading: false, error: message });
  };

  // Reads the tail and merges it into the messages already held — older pages
  // and streamed entries — so a refetch never drops history the reader loaded.
  const refresh = async (current: number) => {
    const startedAt = seq;
    const stateAtStart = stateSeq;
    const capture = !feed && !state.session ? (cursor: string | null) => { checkpoint = cursor; } : undefined;
    const fetched = await fetchRemoteSession(sessionUrl(src, { tail: pageSize }), aborter.signal, capture);
    if (closed || current !== generation) return undefined;
    const fetchedIds = new Set(fetched.messages?.map((message) => message.id));
    const keep = [...streamed.values()]
      .filter((entry) => entry.seq > startedAt || !fetchedIds.has(entry.message.id))
      .map((entry) => entry.message);
    const held = mergeSessionMessages(state.session?.messages, fetched.messages ?? []);
    const session: UnifiedSessionInput = {
      ...fetched,
      messages: mergeSessionMessages(held, keep),
    };
    const live = state.session;
    if (live?.revision !== undefined && (fetched.revision === undefined || live.revision > fetched.revision ||
        (live.revision === fetched.revision && stateSeq !== stateAtStart))) {
      session.revision = live.revision;
      if (live.lifecycleStatus !== undefined) session.lifecycleStatus = live.lifecycleStatus;
      if (live.activityState !== undefined) session.activityState = live.activityState;
    }
    if (typeof fetched.revision === "number") {
      revision = Math.max(revision ?? fetched.revision, fetched.revision);
    }
    const hasOlder =
      state.session === undefined
        ? (fetched.window?.messages ?? 0) > (fetched.messages?.length ?? 0)
        : state.hasOlder;
    emit({ ...state, session, loading: false, hasOlder: hasOlder ?? false });
    return session;
  };

  const shouldFollow = ({ lifecycleStatus }: UnifiedSessionInput) =>
    follow ?? (lifecycleStatus !== undefined && !isTerminalSessionLifecycle(lifecycleStatus));

  const reload = async (reason: "facets" | "reset") => {
    const current = ++generation;
    try {
      const session = await refresh(current);
      if (reason === "reset" && session && !closed && current === generation && shouldFollow(session)) startFollowing();
    } catch (cause) {
      if (!closed && current === generation) fail(errorMessage(cause));
    }
  };

  const loadOlder = (): Promise<void> => {
    const oldest = state.session?.messages?.[0]?.id;
    if (closed || olderPage || !state.hasOlder || !oldest) return olderPage ?? Promise.resolve();
    const history = historyGeneration;
    emit({ ...state, loadingOlder: true });
    olderPage = fetchRemoteSession(sessionUrl(src, { before: oldest, limit: pageSize }), aborter.signal)
      .then((page) => {
        if (history !== historyGeneration) return;
        const older = page.messages ?? [];
        // A page that loads clears the alert a failed page raised, never a
        // stream's terminal error.
        const { error, ...rest } = state;
        const session = state.session!;
        emit({
          ...rest,
          ...(error !== undefined && error !== pageError ? { error } : {}),
          loadingOlder: false,
          hasOlder: older.length === pageSize,
          session: { ...session, messages: mergeSessionMessages(older, session.messages ?? []) },
        });
        pageError = undefined;
      })
      .catch((reason: unknown) => {
        if (closed || history !== historyGeneration) return;
        pageError = errorMessage(reason);
        emit({ ...state, loadingOlder: false, error: pageError });
      })
      .finally(() => {
        if (history === historyGeneration) olderPage = undefined;
      });
    return olderPage;
  };

  const readFrame = (event: Event): unknown => {
    try {
      return JSON.parse((event as MessageEvent).data as string);
    } catch (cause) {
      fail(`Unparseable ${event.type} frame from ${url}: ${String(cause)}`);
      return undefined;
    }
  };

  const acceptEntry = (message: unknown, raw: string) => {
    if (!isRecord(message) || typeof message.id !== "string" || !message.id) {
      fail(`Entry frame from ${origin()} has no message id: ${raw}`);
      return;
    }
    const entry = message as unknown as SessionUIMessage;
    streamed.set(message.id, { message: entry, seq: ++seq });
    // A feed is subscribed before the first read lands: the read merges what
    // was streamed meanwhile, so there is nothing to show yet.
    const session = state.session;
    if (!session) return;
    emit({
      ...state,
      session: { ...session, messages: mergeSessionMessages(session.messages, [entry]) },
    });
  };

  const acceptState = (frame: unknown, raw: string, incremental = false) => {
    if (
      !isRecord(frame) ||
      typeof frame.revision !== "number" ||
      typeof frame.lifecycleStatus !== "string" ||
      typeof frame.facets !== "string"
    ) {
      fail(`State frame from ${origin()} lacks a numeric revision, a lifecycleStatus, and facets: ${raw}`);
      return;
    }
    // Before the first read the read itself is authoritative; a feed's state
    // frame that beats it has nothing to add.
    if (!state.session) return;
    const next = frame as unknown as SessionFollowState;
    stateSeq++;
    const revisionIncreased = revision === undefined || next.revision > revision;
    const refreshRevision = revisionIncreased && (!incremental || facets === undefined);
    emit({
      ...state,
      session: {
        ...state.session,
        lifecycleStatus: next.lifecycleStatus,
        ...(incremental && revisionIncreased ? { revision: next.revision } : {}),
        ...(typeof next.activityState === "string" ? { activityState: next.activityState } : {}),
      },
    });
    // The first state frame's facets is the baseline: it never triggers a
    // refetch by itself, only a higher revision does (as before facets
    // existed). Any later frame whose facets differ from the last one seen
    // does trigger a refetch, independently of revision.
    const facetsChanged = facets !== undefined && next.facets !== facets;
    facets = next.facets;
    if (revisionIncreased) revision = next.revision;
    if (refreshRevision || facetsChanged) void reload("facets");
    if (isTerminalSessionLifecycle(next.lifecycleStatus)) stopFollowing();
  };

  const onEntry = (event: Event) => {
    const message = readFrame(event);
    if (message !== undefined) acceptEntry(message, String((event as MessageEvent).data));
  };

  const onState = (event: Event) => {
    const frame = readFrame(event);
    const message = event as MessageEvent;
    if (frame !== undefined) acceptState(frame, String(message.data), Boolean(message.lastEventId));
  };

  const followFeed = (subscribe: SessionFeedSubscription) => {
    unsubscribeFeed = subscribe({
      onEntry: (entry) => acceptEntry(entry, JSON.stringify(entry)),
      onState: (next) => acceptState(next, JSON.stringify(next)),
      onError: (error) => fail(`Session feed for ${src} reported an error: ${error}`),
    });
  };

  // Resumes after the newest real message held, so the server replays only
  // what came later; a placeholder is no position in the transcript, so a
  // reader holding only placeholders follows from the start. A reconnect
  // reuses this URL; replayed entries upsert by id.
  const startFollowing = () => {
    const newest = state.session?.messages?.filter((message) => !message.placeholder).at(-1)?.id;
    url = sessionUrl(src, checkpoint ? { follow: 1, cursor: checkpoint } : newest ? { follow: 1, after: newest } : { follow: 1 });
    const es = eventSourceFactory(url);
    source = es;
    let received = false;
    const onError = (event: Event) => {
      const data = (event as MessageEvent).data;
      if (typeof data === "string") {
        const frame = readFrame(event);
        if (frame === undefined) return;
        const reported = isRecord(frame) && typeof frame.error === "string" ? frame.error : data;
        if (isRecord(frame) && frame.code === "session_access_revoked") {
          generation++;
          historyGeneration++;
          olderPage = undefined;
          streamed.clear();
          aborter.abort();
          stopFollowing();
          emit({ loading: false, error: reported }, "clear");
          return;
        }
        if (isRecord(frame) && frame.code === "session_stream_reset") {
          // The reload hands back a fresh cursor; one that resets again before
          // any data is unusable, and reloading would only loop.
          if (resetWithoutData) {
            fail(`Session stream ${url} reset again right after a reload: ${reported}`);
            return;
          }
          resetWithoutData = true;
          stopFollowing();
          historyGeneration++;
          olderPage = undefined;
          streamed.clear();
          revision = undefined;
          facets = undefined;
          checkpoint = null;
          emit({ loading: true }, "clear");
          void reload("reset");
          return;
        }
        fail(`Session stream ${url} reported an error: ${reported}`);
        return;
      }
      // After data has arrived, a dropped connection reconnects on its own and
      // the server replays; entries upsert by id, so the replay is idempotent.
      if (received && es.readyState !== 2) return;
      fail(
        received
          ? `Lost the session stream ${url}`
          : `Could not connect to the session stream ${url}`,
      );
    };
    es.addEventListener("entry", (event) => {
      received = true;
      resetWithoutData = false;
      onEntry(event);
    });
    es.addEventListener("state", (event) => {
      received = true;
      resetWithoutData = false;
      onState(event);
    });
    es.addEventListener("error", onError);
  };

  // A feed delivers only what happens after it is subscribed, so it is
  // subscribed before the read rather than after it.
  if (feed && follow !== false) followFeed(feed);

  const loaded = refresh(++generation).then(
    (session) => {
      if (!session) throw new Error(`Session ${src} was closed before it loaded`);
      const wanted = shouldFollow(session);
      if (feed) {
        if (!wanted) stopFollowing();
      } else if (wanted && !closed) {
        startFollowing();
      }
      return session;
    },
    (reason: unknown) => {
      if (!closed) fail(errorMessage(reason));
      throw reason;
    },
  );

  return {
    loaded,
    loadOlder,
    close: () => {
      closed = true;
      aborter.abort();
      stopFollowing();
    },
  };
}

const IDLE: RemoteSessionState = { loading: false };
const LOADING: RemoteSessionState = { loading: true };

export interface RemoteSessionView extends RemoteSessionState {
  /** See RemoteSessionHandle.loadOlder; a no-op before the session loads. */
  loadOlder: () => Promise<void>;
}

/** Loads `src` (undefined loads nothing) and follows it on demand; see
 *  `RemoteSessionOptions`. Changing `src`, `follow` or `pageSize`, or
 *  unmounting, closes the previous stream. */
export function useRemoteSession(
  src: string | undefined,
  { follow, pageSize, feed }: RemoteSessionOptions = {},
): RemoteSessionView {
  const factoryRef = useLatest(useEventSourceFactory());
  // A host usually builds the subscription inline, so only its presence — not
  // its identity — restarts the session.
  const feedRef = useLatest(feed);
  const hasFeed = feed !== undefined;
  // A follow or page-size change reopens the same src: it starts from the
  // transcript already on screen rather than blanking it back to loading.
  const held = useRef<{ src: string; state: RemoteSessionState }>(undefined);
  const store = useMemo(() => {
    const seed = (): RemoteSessionState | undefined => {
      const last = held.current;
      if (src === undefined || last?.src !== src || !last.state.session) return undefined;
      const { error: _error, loadingOlder: _loadingOlder, ...rest } = last.state;
      return { ...rest, loading: false };
    };
    let snapshot = src === undefined ? IDLE : (seed() ?? LOADING);
    let handle: RemoteSessionHandle | undefined;
    return {
      getSnapshot: () => snapshot,
      loadOlder: () => handle?.loadOlder() ?? Promise.resolve(),
      subscribe(notify: () => void) {
        if (src === undefined) return () => {};
        const subscription = feedRef.current;
        if (hasFeed && !subscription) throw new Error(`The session feed for ${src} was removed while it was followed`);
        handle = openRemoteSession(src, {
          ...(follow === undefined ? {} : { follow }),
          ...(pageSize === undefined ? {} : { pageSize }),
          ...(subscription && hasFeed ? { feed: subscription } : {}),
          eventSourceFactory: factoryRef.current,
          initial: seed(),
          onChange(state) {
            snapshot = state;
            held.current = { src, state };
            notify();
          },
        });
        // Load failures already reach the snapshot through onChange.
        handle.loaded.catch(() => undefined);
        return () => {
          handle?.close();
          handle = undefined;
          snapshot = seed() ?? LOADING;
        };
      },
    };
  }, [src, follow, pageSize, hasFeed, factoryRef, feedRef]);
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  return useMemo(() => ({ ...state, loadOlder: store.loadOlder }), [state, store]);
}

/** What a host learns about a `src`-backed inspector's load. `error` carries
 *  the server's message (a 404 body's `error` field or plain text) or the
 *  follow stream's terminal error frame. */
export type SessionInspectorLoadState =
  | { status: "loading" | "ready" }
  | { status: "error"; error: Error };

/** Reports `state` to `onChange` whenever its status or error changes; never
 *  when `enabled` is false (in-memory sessions have no load to report). */
export function useReportLoadState({
  state,
  enabled,
  onChange,
}: {
  state: Pick<RemoteSessionState, "loading" | "error">;
  enabled: boolean;
  onChange: ((state: SessionInspectorLoadState) => void) | undefined;
}) {
  const onChangeRef = useLatest(onChange);
  const { loading, error } = state;
  useEffect(() => {
    if (!enabled) return;
    onChangeRef.current?.(
      error !== undefined
        ? { status: "error", error: new Error(error) }
        : { status: loading ? "loading" : "ready" },
    );
  }, [enabled, loading, error, onChangeRef]);
}

export interface RemoteCollectionState {
  /** The collection with its current item's session loaded, once it is. */
  collection?: SessionCollectionInput;
  error?: string;
  loading: boolean;
}

/** Loads the current item of a collection when it carries only `src`, so the
 *  hierarchy (which requires a loaded current session) can render. */
export function useRemoteCollection(
  collection: SessionCollectionInput | undefined,
  options: RemoteSessionOptions = {},
): RemoteCollectionState {
  const current = collection?.sessions.find(
    (item) => item.id === collection.currentSessionId,
  );
  const src = current && !current.session ? current.src : undefined;
  const remote = useRemoteSession(src, options);
  return useMemo(() => {
    if (!collection) return IDLE;
    if (src === undefined || !current) return { collection, loading: false };
    const status = {
      loading: remote.loading,
      ...(remote.error ? { error: remote.error } : {}),
    };
    if (!remote.session) return status;
    const session = remote.session;
    return {
      ...status,
      collection: {
        ...collection,
        sessions: collection.sessions.map((item) =>
          item === current ? { ...item, session } : item,
        ),
      },
    };
  }, [collection, current, src, remote]);
}

function errorDetail(body: string) {
  const text = body.trim();
  if (!text) return "empty response body";
  try {
    const parsed: unknown = JSON.parse(text);
    if (isRecord(parsed) && typeof parsed.error === "string") return parsed.error;
  } catch {
    // Not JSON: the text itself is the detail.
  }
  return text;
}

function errorMessage(reason: unknown) {
  return reason instanceof Error ? reason.message : String(reason);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
