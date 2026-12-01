import { useEffect, useRef, useState } from "react";
import type { JsonSchemaObject } from "../components/json-schema-form-types";
import { useEventSourceFactory } from "./event-source";

// use-prompts is the generic clicky-ui client for the clicky `prompt` manager
// (the Go-side question/elicitation broker). Like use-task-runs it is SSE-first —
// it subscribes to the manager's SSEHandler (event: prompts carrying the full
// filtered listing) and falls back to polling the JSON endpoint. It speaks only
// PromptSnapshot, no app concepts; producers (commit checks, tool approvals, AI
// elicitation) are indistinguishable here.

/** PromptSnapshot mirrors the Go prompt.PromptSnapshot wire shape. */
export interface PromptSnapshot {
  id: string;
  kind?: string;
  title: string;
  description?: string;
  schema: JsonSchemaObject;
  /** Page-runtime selector the prompt's form runs in: `clicky-ui` (stock), `facet`, `facet@1.2.0` or a folder. */
  runtime?: string;
  /** A custom TSX/MDX page (a key of `files`) that replaces the schema form and submits via `host.emit("submit", values)`. */
  page?: string;
  /** Source files for `page` and the schema's `x-clicky-extensions`, keyed by the path they are referenced by. */
  files?: Record<string, string>;
  /** pending | answered | cancelled | expired */
  state: string;
  value?: Record<string, unknown>;
  cancelled?: boolean;
  owner?: string;
  labels?: Record<string, string>;
  createdAt?: string;
  resolvedAt?: string;
}

export interface PromptFilter {
  owner?: string | undefined;
  kind?: string | undefined;
  state?: string | undefined;
  labels?: Record<string, string> | undefined;
}

export interface UsePromptsOptions extends PromptFilter {
  /** Base path the prompt API is mounted under, e.g. "/api/todos". */
  basePath?: string | undefined;
  enabled?: boolean | undefined;
  pollMs?: number | undefined;
  forcePoll?: boolean | undefined;
}

export interface UsePromptsResult {
  prompts: PromptSnapshot[];
  /** Pending prompts only (state === "pending"), newest first. */
  pending: PromptSnapshot[];
  status: string;
}

const DEFAULT_BASE = "/api/todos";
const DEFAULT_POLL_MS = 2_000;
const NO_PROMPTS: PromptSnapshot[] = [];

function hasEventSource(): boolean {
  return typeof globalThis !== "undefined" && typeof globalThis.EventSource !== "undefined";
}

function filterQuery(filter: PromptFilter): string {
  const params = new URLSearchParams();
  if (filter.owner) params.set("owner", filter.owner);
  if (filter.kind) params.set("kind", filter.kind);
  if (filter.state) params.set("state", filter.state);
  for (const [k, v] of Object.entries(filter.labels ?? {})) params.append("label", `${k}=${v}`);
  return params.toString();
}

type PromptSink = { onPrompts: (prompts: PromptSnapshot[]) => void; onStatus: (status: string) => void };

const CONNECTION_LOST = "connection lost — retrying";

// Polls the JSON listing until the returned stop function runs; an aborted or
// stopped poll never delivers its response.
function startPolling({ url, pollMs, onPrompts, onStatus }: PromptSink & { url: string; pollMs: number }): () => void {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tick = async () => {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal });
      if (res.ok) {
        const prompts = (await res.json()) as PromptSnapshot[];
        if (controller.signal.aborted) return;
        onPrompts(prompts);
        onStatus("polling");
      }
    } catch {
      if (controller.signal.aborted) return;
      onStatus(CONNECTION_LOST);
    }
    if (!controller.signal.aborted) timer = setTimeout(tick, pollMs);
  };
  void tick();
  return () => {
    controller.abort();
    if (timer) clearTimeout(timer);
  };
}

function startStream({ es, onPrompts, onStatus }: PromptSink & { es: ReturnType<ReturnType<typeof useEventSourceFactory>> }): () => void {
  onStatus("connected");
  es.addEventListener("prompts", (e) => {
    try {
      onPrompts(JSON.parse((e as MessageEvent).data) as PromptSnapshot[]);
    } catch {
      /* ignore malformed frame */
    }
  });
  es.onerror = () => onStatus(CONNECTION_LOST);
  return () => es.close();
}

/** Resolve a prompt by id with an answer (or cancel it). */
export async function answerPrompt(
  basePath: string,
  id: string,
  answer: { values?: Record<string, unknown>; cancelled?: boolean },
): Promise<void> {
  const res = await fetch(`${basePath}/prompts/${encodeURIComponent(id)}/answer`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(answer),
  });
  if (!res.ok) {
    throw new Error((await res.text()) || `answer failed: ${res.status}`);
  }
}

// usePrompts subscribes to the filtered prompt listing. The stream has no
// completion terminal — a dashboard stays subscribed to observe new prompts.
export function usePrompts(options: UsePromptsOptions = {}): UsePromptsResult {
  const {
    owner,
    kind,
    state: stateFilter,
    labels,
    basePath = DEFAULT_BASE,
    enabled = true,
    pollMs = DEFAULT_POLL_MS,
    forcePoll = false,
  } = options;

  // The listing is tagged with the API and filter it came from, so a changed
  // basePath or filter shows nothing rather than the previous scope's prompts
  // until its own subscription delivers.
  const query = filterQuery({ owner, kind, state: stateFilter, labels });
  const scope = `${basePath}/prompts?${query}`;
  const [listing, setListing] = useState<{ scope: string; prompts: PromptSnapshot[] }>({ scope, prompts: NO_PROMPTS });
  const [status, setStatus] = useState("idle");

  const eventSourceFactory = useEventSourceFactory();
  const eventSourceFactoryRef = useRef(eventSourceFactory);
  useEffect(() => {
    eventSourceFactoryRef.current = eventSourceFactory;
  }, [eventSourceFactory]);

  useEffect(() => {
    if (!enabled) return;
    const setPrompts = (prompts: PromptSnapshot[]) => setListing({ scope, prompts });
    const url = `${basePath}/prompts${query ? `?${query}` : ""}`;
    if (forcePoll || !hasEventSource()) {
      return startPolling({ url, pollMs, onPrompts: setPrompts, onStatus: setStatus });
    }
    return startStream({
      es: eventSourceFactoryRef.current(`${basePath}/prompts/stream${query ? `?${query}` : ""}`),
      onPrompts: setPrompts,
      onStatus: setStatus,
    });
  }, [scope, query, basePath, enabled, pollMs, forcePoll]);

  const prompts = listing.scope === scope ? listing.prompts : NO_PROMPTS;
  const pending = prompts.filter((p) => p.state === "pending");
  return { prompts, pending, status };
}
