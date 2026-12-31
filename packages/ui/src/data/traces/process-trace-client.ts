/** A window of a trace stream: the records after `afterSeq` through `toSeq` (absent or 0: unbounded). */
export type TraceRef = {
  kind: string;
  stream: string;
  afterSeq?: number;
  toSeq?: number;
};

/** The streams of a process capture. */
export type ProcessTraceRefs = {
  tree: TraceRef;
  samples: TraceRef;
  facets: TraceRef;
  stacks?: TraceRef;
  goprof?: TraceRef;
};

/** The sessions of a running capture, which a checkpoint names. */
export type ProcessTraceSessions = {
  samples?: string;
  stacks?: string;
};

/** How a trace store is reached: the path it is mounted at, and the host's own fetch and URLs when it needs them. */
export type ProcessTraceTransport = {
  mount: string;
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  /** Builds the URL of a store route, `path` being relative to the mount. Without it the route is below `mount`. */
  buildUrl?: (path: string, query: URLSearchParams) => string;
};

export type ProcessTraceClient = ReturnType<typeof processTraceClient>;

function windowQuery(ref: TraceRef, extra: Record<string, string>): URLSearchParams {
  const query = new URLSearchParams({ stream: ref.stream });
  if (ref.afterSeq) query.set("afterSeq", String(ref.afterSeq));
  if (ref.toSeq) query.set("toSeq", String(ref.toSeq));
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  return query;
}

const tracePath = (kind: string, route: string) => `traces/${encodeURIComponent(kind)}/${route}`;

/** The reads and the one write of a trace store, as Telltale's `traceserve` serves them. */
export function processTraceClient({ mount, fetch: send, buildUrl }: ProcessTraceTransport) {
  const url = (path: string, query: URLSearchParams) =>
    buildUrl ? buildUrl(path, query) : `${mount}/${path}${query.size ? `?${query}` : ""}`;

  async function request(what: string, target: string, init: RequestInit): Promise<Response> {
    const res = await (send ?? globalThis.fetch)(target, init);
    if (res.ok) return res;
    const text = (await res.text()).trim();
    throw new Error(`${what} failed (${res.status})${text ? `: ${text}` : ""}`);
  }

  const read = (what: string, target: string, signal: AbortSignal) => request(what, target, { signal, cache: "no-store" });

  return {
    exportUrl: (ref: TraceRef, format: string) => url(`api/v1/${tracePath(ref.kind, "export")}`, windowQuery(ref, { format })),
    followUrl: (ref: TraceRef) => url(tracePath(ref.kind, "records"), windowQuery(ref, { follow: "1" })),
    detailUrl: (stream: string) => url("processes", new URLSearchParams({ follow: "1", view: "detail", stream })),

    /** The highest seq the stream has committed; 0 when it has none. */
    async latestSeq(ref: TraceRef, signal: AbortSignal): Promise<number> {
      const query = new URLSearchParams({ stream: ref.stream });
      const res = await read(`read ${ref.kind} stream`, url(`api/v1/${tracePath(ref.kind, "seq")}`, query), signal);
      const { seq } = (await res.json()) as { seq?: unknown };
      if (typeof seq !== "number") throw new Error(`read ${ref.kind} stream: the answer names no seq`);
      return seq;
    },

    /** The records after `afterSeq` through `toSeq`. */
    async records<T>(ref: TraceRef, afterSeq: number, toSeq: number, signal: AbortSignal): Promise<T[]> {
      const window = { kind: ref.kind, stream: ref.stream, afterSeq, toSeq };
      const res = await read(`export ${ref.kind} window`, url(`api/v1/${tracePath(ref.kind, "export")}`, windowQuery(window, { format: "ndjson" })), signal);
      const body = await res.text();
      return body.split("\n").filter((line) => line.trim() !== "").map((line) => JSON.parse(line) as T);
    },

    /** Has a running session take a reading now. */
    async checkpoint(session: string, params: Record<string, string>): Promise<void> {
      await request("checkpoint", url(`api/v1/sessions/${encodeURIComponent(session)}/checkpoint`, new URLSearchParams()), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(params),
      });
    },
  };
}
