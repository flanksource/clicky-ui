import { existsSync, lstatSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { validateDependencies } from "@flanksource/page-runtime/sw";
import { writeFileAtomic } from "./files";
import { badRequest, HttpError, jsonRoute, readJsonBody, sendJson, validated } from "./http";
import { sourceHash } from "./source-hash";
import type { ErrorLogger, MiddlewareApp } from "./middleware";
import { parseProfileLayer, type DependencyDocument } from "../src/browser-mode/dependency-defaults";
import { RUNTIME_DEPENDENCIES_ROUTE } from "../src/routes";

type Options = { root: string; workspaceRoot?: string };
type Scope = DependencyDocument["scope"];

/** Package-manager specs that name a local or catalog package rather than a registry range; only the package name matters here. */
const localSpec = /^(?:workspace|catalog|link|file):/;

/** Names the workspace installs through its package manager; under `strict` and `ask` they are always allowed. */
function packageNames(source: string): string[] {
  const document = JSON.parse(source || "{}") as Record<string, unknown>;
  const names = (field: string) => {
    const value = document[field];
    if (value === undefined) return [];
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`package.json.${field}: expected an object`);
    const registry = Object.fromEntries(Object.entries(value).map(([name, spec]) => [name, typeof spec === "string" && localSpec.test(spec) ? "*" : spec]));
    return Object.keys(validateDependencies(registry, `package.json.${field}`));
  };
  return [...new Set(["dependencies", "peerDependencies"].flatMap(names))].sort();
}

export function readDependencyDocument(options: Options & { scope: Scope }): DependencyDocument {
  const workspaceRoot = options.workspaceRoot ?? resolve(options.root, "../..");
  const file = options.scope === "workspace" ? resolve(workspaceRoot, "package.json") : resolve(workspaceRoot, ".playground/runtime-profile.json");
  for (const path of [dirname(file), file]) if (existsSync(path) && lstatSync(path).isSymbolicLink()) throw badRequest(`Dependency defaults cannot use a symbolic link: ${path}`);
  const source = existsSync(file) ? readFileSync(file, "utf8") : "";
  const layer = parseProfileLayer({ source, scope: options.scope });
  return { scope: options.scope, file, source, hash: sourceHash(source), ...layer, ...(options.scope === "workspace" ? { packageNames: packageNames(source) } : {}) };
}
export function writeDependencyDocument(options: Options & { scope: Scope; source: string; expectedHash: string }): DependencyDocument {
  const opened = readDependencyDocument(options);
  if (opened.hash !== options.expectedHash) throw new HttpError(`${opened.file} changed since preview; preview again`, 409);
  validated(() => {
    parseProfileLayer({ source: options.source, scope: options.scope });
    if (options.scope === "workspace") packageNames(options.source);
  });
  writeFileAtomic(opened.file, options.source);
  return readDependencyDocument(options);
}
export function readDependencyDefaults(options: Options) {
  const profile = readDependencyDocument({ ...options, scope: "profile" }); const workspace = readDependencyDocument({ ...options, scope: "workspace" });
  return { profile: profile.dependencies, workspace: workspace.dependencies, policies: { ...(profile.policy ? { profile: profile.policy } : {}), ...(workspace.policy ? { workspace: workspace.policy } : {}) }, packageNames: workspace.packageNames ?? [] };
}

export function registerDependencyDefaults({ middlewares, logger, ...options }: Options & { middlewares: MiddlewareApp; logger: ErrorLogger }) {
  middlewares.use(RUNTIME_DEPENDENCIES_ROUTE, jsonRoute(logger, "playground-runtime-dependencies", async (request, response) => {
    const scope = new URL(request.url ?? "/", "http://playground").searchParams.get("scope");
    if (scope !== "workspace" && scope !== "profile") throw badRequest("scope must be workspace or profile");
    if (request.method === "GET") return sendJson(response, 200, readDependencyDocument({ ...options, scope }));
    if (request.method !== "PUT") throw new HttpError("GET or PUT required", 405);
    const body = await readJsonBody(request);
    if (typeof body["source"] !== "string" || typeof body["expectedHash"] !== "string") throw badRequest("source and expectedHash are required");
    sendJson(response, 200, writeDependencyDocument({ ...options, scope, source: body["source"], expectedHash: body["expectedHash"] }));
  }));
}
