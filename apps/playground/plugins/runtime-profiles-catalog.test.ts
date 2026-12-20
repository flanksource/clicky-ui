import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadRuntimeProfileModelCatalog,
  loadRuntimeProfilePermissionCatalog,
  loadRuntimeProfileRuntimeCatalog,
} from "./runtime-profiles-catalog";

const WHOAMI_URL = "http://captain/api/v1/whoami?models=true";

const respond = (body: unknown, ok = true) => {
  const fetch = vi.fn().mockResolvedValue({
    ok,
    status: ok ? 200 : 503,
    statusText: ok ? "OK" : "Service Unavailable",
    json: () => Promise.resolve(body),
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

describe("loadRuntimeProfileModelCatalog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns the models of Captain's whoami catalog unchanged", async () => {
    const models = [
      {
        id: "claude-sonnet-5-5",
        provider: "anthropic",
        label: "Claude Sonnet 5.5",
        reasoning: true,
        runtime: { model: "claude-sonnet-5-5", mode: "agent" },
      },
    ];
    const fetch = respond({ defaultProvider: "anthropic", models, runtimes: [] });
    await expect(loadRuntimeProfileModelCatalog(WHOAMI_URL)).resolves.toEqual(models);
    expect(fetch).toHaveBeenCalledWith(WHOAMI_URL);
  });

  it.each([
    [[], "whoami catalog must be an object"],
    [{ runtimes: [] }, "whoami catalog.models must be an array"],
    [{ models: [{ provider: "anthropic", label: "x" }] }, "model at index 0 id"],
    [{ models: [{ id: "m", label: "x" }] }, 'model "m" provider'],
  ])("rejects a malformed catalog %#", async (body, message) => {
    respond(body);
    await expect(loadRuntimeProfileModelCatalog(WHOAMI_URL)).rejects.toThrow(message);
  });

  it("names the failed status", async () => {
    respond({}, false);
    await expect(loadRuntimeProfileModelCatalog(WHOAMI_URL)).rejects.toThrow("503 Service Unavailable");
  });
});

const permissions = { modes: {}, toolPolicies: {}, resources: {} };
const schema = {
  type: "object",
  properties: { model: { type: "string" } },
};

describe("loadRuntimeProfileRuntimeCatalog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads the whoami catalog's capabilities and JSON schema without projecting them away", async () => {
    const runtimes = [
      {
        family: "codex",
        provider: "openai",
        catalogPrefix: "codex-agent",
        modes: [
          {
            mode: "agent",
            permissions: {
              ...permissions,
              modes: { plan: { kind: "native" } },
            },
            schema,
          },
        ],
      },
    ];
    respond({ models: [], runtimes });

    await expect(loadRuntimeProfileRuntimeCatalog(WHOAMI_URL)).resolves.toEqual(runtimes);
  });

  it("names the whoami field a catalog without runtimes lacks", async () => {
    respond({ models: [] });
    await expect(loadRuntimeProfileRuntimeCatalog(WHOAMI_URL)).rejects.toThrow("whoami catalog.runtimes must be an array");
  });

  it.each([
    [[], "contains no runtime families"],
    [
      [
        {
          family: "codex",
          provider: "openai",
          catalogPrefix: "codex",
          modes: [],
        },
      ],
      'runtime family "codex" contains no modes',
    ],
    [
      [
        {
          family: "codex",
          provider: "openai",
          catalogPrefix: "codex",
          modes: [{ mode: "agent", schema }],
        },
      ],
      'runtime provider "openai" mode "agent" is missing permission capabilities',
    ],
    [
      [
        {
          family: "codex",
          provider: "openai",
          catalogPrefix: "codex",
          modes: [
            {
              mode: "agent",
              permissions,
            },
          ],
        },
      ],
      'runtime provider "openai" mode "agent" is missing its JSON schema',
    ],
  ])("rejects malformed runtime catalogs", async (runtimes, message) => {
    respond({ models: [], runtimes });

    await expect(loadRuntimeProfileRuntimeCatalog(WHOAMI_URL)).rejects.toThrow(message);
  });
});

describe("loadRuntimeProfilePermissionCatalog", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads every permission domain for the selected provider and mode", async () => {
    const catalog = {
      tools: [{ id: "Read" }],
      mcp: [{ id: "postgres" }],
      plugins: [{ id: "review-toolkit" }],
      skills: [{ id: "agent-browser" }],
    };
    const fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(catalog), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetch);

    await expect(
      loadRuntimeProfilePermissionCatalog(
        "http://captain/api/captain/ai/permissions/catalog",
        { provider: "anthropic", mode: "cli" },
      ),
    ).resolves.toEqual(catalog);
    expect(fetch).toHaveBeenCalledWith(
      "http://captain/api/captain/ai/permissions/catalog?provider=anthropic&mode=cli",
    );
  });

  it("rejects a catalog missing one of its permission domains", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ tools: [], mcp: [], skills: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );

    await expect(
      loadRuntimeProfilePermissionCatalog(
        "http://captain/api/captain/ai/permissions/catalog",
        { provider: "anthropic", mode: "cli" },
      ),
    ).rejects.toThrow("permission catalog.plugins must be an array");
  });
});
