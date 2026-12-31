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
  fetch?: ((url: string, init?: RequestInit) => Promise<Response>) | undefined;
  /** Builds the URL of a store route, `path` being relative to the mount. Without it the route is below `mount`. */
  buildUrl?: ((path: string, query: URLSearchParams) => string) | undefined;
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

/** Why a request was refused; `toSeq` ends the part of a too large window that fits one answer. */
type Refusal = { code?: string; error: string; toSeq?: number };

// A recorder refuses in JSON (`{code, error}`), `traceserve` in plain text.
function refusalOf(text: string): Refusal {
  try {
    const body = JSON.parse(text) as Partial<Refusal> | null;
    if (typeof body?.error === "string") return body as Refusal;
  } catch {
    // Not JSON: the text itself says why.
  }
  return { error: text };
}

const failure = (what: string, status: number, reason: string) => new Error(`${what} failed (${status})${reason ? `: ${reason}` : ""}`);

const reading = (signal: AbortSignal): RequestInit => ({ signal, cache: "no-store" });

/**
 * A store's URLs and the requests to them, through the host's fetch when it has
 * one. The transport is read at each request, so a host may change it.
 */
function storeRoutes(transport: ProcessTraceTransport) {
  // A mount ending in "/" would double it, and "//path" names another host.
  const url = (path: string, query: URLSearchParams) =>
    transport.buildUrl ? transport.buildUrl(path, query) : `${transport.mount.endsWith("/") ? transport.mount.slice(0, -1) : transport.mount}/${path}${query.size ? `?${query}` : ""}`;
  const fetched = (target: string, init: RequestInit) => (transport.fetch ?? globalThis.fetch)(target, init);

  return {
    url,
    fetched,
    exportUrl: (ref: TraceRef, format: string) => url(`api/v1/${tracePath(ref.kind, "export")}`, windowQuery(ref, { format })),
    async request(what: string, target: string, init: RequestInit): Promise<Response> {
      const res = await fetched(target, init);
      if (res.ok) return res;
      throw failure(what, res.status, refusalOf((await res.text()).trim()).error);
    },
  };
}

type Window = TraceRef & { afterSeq: number; toSeq: number };

/** One export answer: the window's records, or that it is too large and where the part that fits ends. */
async function exported<T>(routes: ReturnType<typeof storeRoutes>, window: Window, signal: AbortSignal): Promise<{ rows: T[] } | { fits: number; refused: Error }> {
  const what = `export ${window.kind} window`;
  const res = await routes.fetched(routes.exportUrl(window, "ndjson"), reading(signal));
  const body = await res.text();
  if (res.ok) return { rows: body.split("\n").filter((line) => line.trim() !== "").map((line) => JSON.parse(line) as T) };
  const refusal = refusalOf(body.trim());
  const refused = failure(what, res.status, refusal.error);
  if (res.status !== 413 || refusal.code !== "window_too_large") throw refused;
  if (!refusal.toSeq) throw failure(what, res.status, `the ${window.stream} record after seq ${window.afterSeq} alone does not fit one answer`);
  return { fits: refusal.toSeq, refused };
}

/** The window's records in seq order, read in parts when one answer cannot hold them. */
async function windowRecords<T>(routes: ReturnType<typeof storeRoutes>, window: Window, signal: AbortSignal): Promise<T[]> {
  let rows: T[] = [];
  // `fits` is the end the server named for the part from `from`; refusing that too is final.
  for (let from = window.afterSeq, fits: number | undefined; from < window.toSeq; ) {
    const end: number = fits ?? window.toSeq;
    const answer = await exported<T>(routes, { ...window, afterSeq: from, toSeq: end }, signal);
    if ("rows" in answer) {
      rows = rows.concat(answer.rows);
      from = end;
      fits = undefined;
    } else if (fits === undefined && answer.fits > from && answer.fits < end) {
      fits = answer.fits;
    } else {
      throw answer.refused;
    }
  }
  return rows;
}

/** The reads and the one write of a trace store, as Telltale's `traceserve` serves them. */
export function processTraceClient(transport: ProcessTraceTransport) {
  const routes = storeRoutes(transport);
  const { url, request } = routes;

  return {
    exportUrl: routes.exportUrl,
    followUrl: (ref: TraceRef) => url(tracePath(ref.kind, "records"), windowQuery(ref, { follow: "1" })),
    detailUrl: (stream: string) => url("processes", new URLSearchParams({ follow: "1", view: "detail", stream })),

    /** The highest seq the stream has committed; 0 when it has none. */
    async latestSeq(ref: TraceRef, signal: AbortSignal): Promise<number> {
      const query = new URLSearchParams({ stream: ref.stream });
      const res = await request(`read ${ref.kind} stream`, url(`api/v1/${tracePath(ref.kind, "seq")}`, query), reading(signal));
      const { seq } = (await res.json()) as { seq?: unknown };
      if (typeof seq !== "number") throw new Error(`read ${ref.kind} stream: the answer names no seq`);
      return seq;
    },

    /** The records after `afterSeq` through `toSeq`. */
    records: <T>({ kind, stream }: TraceRef, afterSeq: number, toSeq: number, signal: AbortSignal) =>
      windowRecords<T>(routes, { kind, stream, afterSeq, toSeq }, signal),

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
