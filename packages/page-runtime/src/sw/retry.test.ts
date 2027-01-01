import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BASE_PLUGINS } from "./compiler.ts";
import { digest } from "./integrity.ts";
import { fetchJson } from "./resolver.ts";
import { createRouter } from "./router.ts";
import { memoryCaches } from "../link/testing-cache.ts";
import { exampleLock } from "../link/testing-fixtures.ts";
import type { WorkerActivity } from "../activity-schema.ts";
import type { RuntimeProfile } from "../schema.ts";

const origin = "https://runtime.example";
const profile: RuntimeProfile = { runtimeDomain: "runtime.example", embedders: ["https://host.example"], packageOrigin: "https://packages.example", registry: "https://registry.example", managed: {}, policy: { dependencies: "strict" }, minReleaseAgeDays: 0, network: { allow: [] }, csp: { add: {} }, links: "deny", sources: ["host"], readinessTimeoutMs: 1000 };

type Reply = () => Response;
const offline: Reply = () => { throw new TypeError("Failed to fetch"); };
const status = (code: number): Reply => () => new Response("unavailable", { status: code });

function scripted(replies: Reply[]) {
  const inits: (RequestInit | undefined)[] = [];
  const fetcher: typeof fetch = async (_input, init) => { inits.push(init); return replies[Math.min(inits.length, replies.length) - 1]!(); };
  return { fetcher, inits };
}
/** Runs a download to its end without waiting for its real delays. */
async function settled<T>(download: Promise<T>): Promise<{ value: T } | { error: Error }> {
  let pending = true;
  const result = download.then((value) => ({ value }), (error: Error) => ({ error })).finally(() => { pending = false; });
  // Hashing finishes outside the fake clock, so a delay can start after any one advance.
  while (pending) { await vi.advanceTimersByTimeAsync(1000); await new Promise((turn) => setImmediate(turn)); }
  return result;
}

beforeEach(() => { vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] }); });
afterEach(() => { vi.useRealTimers(); });

describe("package metadata", () => {
  const good: Reply = () => new Response('{"versions":{}}');
  it.each<[string, Reply]>([
    ["a network failure", offline],
    ["a body cut short", () => new Response('{"versions":{"1.0')],
    ["a server error", status(503)],
    ["a rate limit", status(429)],
  ])("is downloaded again past the HTTP cache after %s", async (_name, failure) => {
    const { fetcher, inits } = scripted([failure, good]);
    expect(await settled(fetchJson(fetcher, "https://registry.example/acme"))).toEqual({ value: { versions: {} } });
    expect(inits.map((init) => init?.cache)).toEqual([undefined, "reload"]);
  });

  it("reports the last failure after three attempts", async () => {
    const { fetcher, inits } = scripted([offline]);
    expect(await settled(fetchJson(fetcher, "https://registry.example/acme"))).toMatchObject({ error: { message: "Failed to fetch" } });
    expect(inits).toHaveLength(3);
  });

  it("does not repeat a request the registry refused", async () => {
    const { fetcher, inits } = scripted([status(404), good]);
    expect(await settled(fetchJson(fetcher, "https://registry.example/acme"))).toMatchObject({ error: { message: "fetch https://registry.example/acme: HTTP 404" } });
    expect(inits).toHaveLength(1);
  });
});

describe("a library file", () => {
  const path = "acme@1.0.0/index.js";
  const code = "export default 1;";
  async function serve(replies: Reply[]) {
    const lock = exampleLock();
    lock.integrity[path] = await digest(new TextEncoder().encode(code));
    const { fetcher, inits } = scripted(replies);
    const records: WorkerActivity[] = [];
    const caches = memoryCaches();
    await (await caches.open("page-runtime-retry-pages")).put(`${origin}/__runtime/pages/page.tsx`, Response.json({ lock, files: { "page.tsx": "export default null;" } }));
    const router = createRouter({ origin, version: "retry", profile, caches, plugins: BASE_PLUGINS, fetch: fetcher, onActivity: ({ record }) => { records.push(record); } });
    const result = await settled(router.route(new Request(`${origin}/npm/${path}?page=page.tsx`)));
    return { result, inits, records };
  }

  it.each<[string, Reply]>([["a network failure", offline], ["bytes cut short", () => new Response(code.slice(0, 5))], ["a server error", status(502)]])("is downloaded again after %s", async (_name, failure) => {
    const { result, inits } = await serve([failure, () => new Response(code)]);
    if (!("value" in result)) throw result.error;
    expect(result.value.headers.get("x-page-runtime-error")).toBeNull();
    expect(inits.map((init) => init?.cache)).toEqual([undefined, "reload"]);
  });

  const sized = (body: string): Reply => () => new Response(body, { headers: { "content-length": String(body.length) } });
  it.each<[string, Reply[], number | null]>([
    ["every attempt's bytes", [sized(code.slice(0, 5)), sized(code)], 5 + code.length],
    ["an unknown size when one attempt has none", [() => new Response(code.slice(0, 5)), sized(code)], null],
  ])("reports %s as transferred", async (_name, replies, transferredBytes) => {
    expect((await serve(replies)).records).toMatchObject([{ kind: "npm", transferredBytes }]);
  });

  it("is still refused when its bytes never match the lock", async () => {
    const { result, inits } = await serve([() => new Response("export default 'tampered';")]);
    if (!("value" in result)) throw result.error;
    expect(result.value.headers.get("x-page-runtime-error")).toBe("fetch");
    const served = await result.value.text();
    expect(served).toContain(`integrity mismatch for ${path}`);
    expect(served).not.toContain("tampered");
    expect(inits).toHaveLength(3);
  });
});
