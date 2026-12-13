import { useEffect, useRef } from "react";
import type { UseQueryResult } from "@tanstack/react-query";
import { useEventSourceFactory, type EventSourceFactory } from "./event-source";
import { useLatest } from "./use-latest";

const kinds = ["added", "updated", "removed", "dropped"] as const;

export interface CacheChange {
  kind: (typeof kinds)[number];
  key: string;
}

export interface CacheChangeReset {
  scope?: string;
  reason?: string;
}

export interface CacheChangesOptions {
  url: string;
  /** Null waits for the snapshot. An empty cursor resumes an empty legacy log. */
  cursor: string | null;
  onChange: (change: CacheChange | undefined) => void;
  onReset: (reset: CacheChangeReset) => void;
  createEventSource?: EventSourceFactory;
}

type SnapshotQuery = Pick<UseQueryResult, "error" | "errorUpdatedAt" | "isFetching" | "refetch">;

/** Retries transient snapshot failures while a change feed waits to reconnect. */
export function useChangeSnapshotRetry(waiting: boolean, query: SnapshotQuery) {
  const { error, errorUpdatedAt, isFetching, refetch } = query;
  const attempts = useRef(0);
  useEffect(() => {
    if (!waiting) {
      attempts.current = 0;
      return;
    }
    if (!error || isFetching || ("status" in error && (error.status === 401 || error.status === 403 || error.status === 404))) return;
    const delay = 1_000 * 2 ** Math.min(attempts.current, 5);
    const timer = setTimeout(() => {
      attempts.current++;
      void refetch({ cancelRefetch: false });
    }, delay);
    return () => clearTimeout(timer);
  }, [waiting, error, errorUpdatedAt, isFetching, refetch]);
}

export function useCacheChanges(options: CacheChangesOptions) {
  const { url, cursor, createEventSource } = options;
  const factory = useEventSourceFactory(createEventSource);
  const handlers = useLatest(options);
  const lastEvent = useRef<{ url: string; initial: string; id: string; factory: EventSourceFactory } | null>(null);
  useEffect(() => {
    if (cursor === null) return;
    const previous = lastEvent.current;
    const after = previous?.url === url && previous.initial === cursor && previous.factory === factory ? previous.id : cursor;
    const address = after === "" ? url : `${url}${url.includes("?") ? "&" : "?"}after=${encodeURIComponent(after)}`;
    const source = factory(address);
    let ended = false;
    const listeners = kinds.map(kind => [kind, (event: Event) => {
      if (ended) return;
      if (event instanceof MessageEvent && event.lastEventId) {
        lastEvent.current = { url, initial: cursor, id: event.lastEventId, factory };
      }
      const frame = readFrame(event);
      handlers.current.onChange(typeof frame?.key === "string" ? { kind, key: frame.key } : undefined);
    }] as const);
    const reset = (frame: CacheChangeReset) => {
      if (ended) return;
      ended = true;
      lastEvent.current = null;
      handlers.current.onReset(frame);
    };
    const onReset = (event: Event) => {
      const frame = readFrame(event);
      reset({
        ...(typeof frame?.scope === "string" ? { scope: frame.scope } : {}),
        ...(typeof frame?.reason === "string" ? { reason: frame.reason } : {}),
      });
    };
    const onError = () => {
      if (source.readyState === 2) reset({ reason: "closed" });
    };
    for (const [name, listener] of listeners) source.addEventListener(name, listener);
    source.addEventListener("reset", onReset);
    source.addEventListener("error", onError);
    return () => {
      for (const [name, listener] of listeners) source.removeEventListener(name, listener);
      source.removeEventListener("reset", onReset);
      source.removeEventListener("error", onError);
      source.close();
    };
  }, [cursor, factory, handlers, url]);
}

function readFrame(event: Event): Record<string, unknown> | undefined {
  if (!(event instanceof MessageEvent) || typeof event.data !== "string") return;
  try {
    const data: unknown = JSON.parse(event.data);
    if (data && typeof data === "object" && !Array.isArray(data)) return data as Record<string, unknown>;
  } catch {
    // A feed may send a legacy unstructured reset. Callers still resnapshot.
  }
}
