import type { MiddlewareApp, ErrorLogger } from "./middleware";
import type { IncomingMessage } from "node:http";
import type {
  ResolvedRuntimeProfile,
  RuntimeProfileResolveRequest,
  RuntimePresetResolveRequest,
} from "../../../packages/ui/src/data/ai/runtime-profile";
import { normalizeToolCatalog } from "../../../packages/ui/src/data/ai/ChatWindow.tool-catalog";
import {
  loadRuntimeProfileModelCatalog,
  loadRuntimeProfilePermissionCatalog,
  loadRuntimeProfileRuntimeCatalog,
} from "./runtime-profiles-catalog";
import { badRequest, describeError, HttpError, isRecord, jsonRoute, readJsonBody, sendJson } from "./http";
import {
  RUNTIME_PRESETS_ROUTE,
  RUNTIME_PROFILES_MODELS_ROUTE,
  RUNTIME_PROFILES_PERMISSIONS_ROUTE,
  RUNTIME_PROFILES_ROUTE,
  RUNTIME_PROFILES_RUNTIMES_ROUTE,
} from "../src/routes";

export async function resolveRuntimeSelectionFromCaptain(
  resolveURL: string,
  request: RuntimeProfileResolveRequest | RuntimePresetResolveRequest,
): Promise<ResolvedRuntimeProfile> {
  const response = await fetch(resolveURL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  const raw = await response.text();
  if (!response.ok) {
    throw new HttpError(
      raw.trim() ||
        `Captain runtime profile request failed with ${response.status} ${response.statusText}`,
      // A crash in Captain is an upstream failure; what it refuses keeps its status.
      response.status === 500 ? 502 : response.status,
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch (cause) {
    throw new Error(
      `Captain runtime profile response is not valid JSON: ${describeError(cause)}`,
    );
  }
  return normalizeResolution(parsed);
}

function normalizeResolution(value: unknown): ResolvedRuntimeProfile {
  if (
    !isRecord(value) ||
    !isRecord(value.resolved) ||
    !Array.isArray(value.tools) ||
    !isRecord(value.permissions) ||
    !isRecord(value.permissionSupport) ||
    !Array.isArray(value.effectivePolicy)
  ) {
    throw new Error("Captain runtime profile response has an invalid shape");
  }
  const tools = normalizeToolCatalog(value.tools);
  if (tools.length !== value.tools.length) {
    throw new Error(
      "Captain runtime profile response contains an invalid tool",
    );
  }
  return { ...value, tools } as ResolvedRuntimeProfile;
}

/** Anything that fails past the request's own checks is Captain's answer or its absence. */
function fromCaptain<T>(load: Promise<T>, failure = ""): Promise<T> {
  return load.catch((cause: unknown) => {
    if (cause instanceof HttpError) throw cause;
    throw new HttpError(`${failure}${describeError(cause)}`, 502);
  });
}

function permissionTarget(request: IncomingMessage) {
  const query = new URL(request.url ?? "/", "http://playground").searchParams;
  const provider = query.get("provider")?.trim();
  const mode = query.get("mode")?.trim();
  if (!provider || !mode) throw badRequest("permission catalog requires provider and mode");
  return { provider, mode };
}

export function registerRuntimeProfilesMiddleware({ middlewares, logger, whoamiURL, permissionsURL, resolveURL, presetsResolveURL }: {
  middlewares: MiddlewareApp;
  logger: ErrorLogger;
  /** Captain's `GET /api/v1/whoami?models=true`: the model and runtime catalogs. */
  whoamiURL: string;
  permissionsURL: string;
  resolveURL: string;
  presetsResolveURL: string;
}): void {
  let runtimesPromise: ReturnType<typeof loadRuntimeProfileRuntimeCatalog> | undefined;
  const loadRuntimes = () => {
    runtimesPromise ??= loadRuntimeProfileRuntimeCatalog(whoamiURL).catch((cause: unknown) => {
      runtimesPromise = undefined;
      throw cause;
    });
    return runtimesPromise;
  };
  const route = (path: string, method: "GET" | "POST", answer: (request: IncomingMessage) => Promise<unknown>) =>
    middlewares.use(path, jsonRoute(logger, "runtime-profiles", async (request, response) => {
      if (request.method !== method) throw new HttpError(`${method} ${path} is required`, 405);
      sendJson(response, 200, await answer(request));
    }));

  route(RUNTIME_PROFILES_RUNTIMES_ROUTE, "GET", () => fromCaptain(loadRuntimes(), `Unable to load Captain runtimes from ${whoamiURL}: `));
  route(RUNTIME_PROFILES_MODELS_ROUTE, "GET", () => fromCaptain(loadRuntimeProfileModelCatalog(whoamiURL), `Unable to load Captain models from ${whoamiURL}: `));
  route(RUNTIME_PROFILES_PERMISSIONS_ROUTE, "GET", async (request) =>
    fromCaptain(loadRuntimeProfilePermissionCatalog(permissionsURL, permissionTarget(request))));
  for (const [path, upstream] of [[RUNTIME_PROFILES_ROUTE, resolveURL], [RUNTIME_PRESETS_ROUTE, presetsResolveURL]] as const) {
    route(path, "POST", async (request) => {
      const body = await readJsonBody(request);
      return fromCaptain(resolveRuntimeSelectionFromCaptain(upstream, body as RuntimeProfileResolveRequest | RuntimePresetResolveRequest));
    });
  }
}
