import type { IncomingMessage } from "node:http";
import { posix } from "node:path";

import { EXPORTS_ROUTE, EXTERNAL_PAGES_ROUTE, GAVEL_ROUTE, PLAYGROUND_PREFIX } from "../src/routes";
import { sendJson } from "./http";
import type { Middleware } from "./middleware";

export const LAN_WRITES_VARIABLE = "PLAYGROUND_ALLOW_LAN_WRITES";

/** Paths whose writes are limited to this machine: the playground API and its two dev proxies. */
const GUARDED_PREFIXES = [PLAYGROUND_PREFIX, "/gavel-edit-api", "/oipa-api"];
/** Reads a local file named by the request, so it is guarded like a write. */
const LOCAL_HTML_ROUTE = `${EXTERNAL_PAGES_ROUTE}/html`;
const WORKSPACE_ACCESS_ROUTE = `${GAVEL_ROUTE}/api/workspace/access`;
const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

export function lanWritesAllowed(value: string | undefined): boolean {
  if (value === undefined || value === "" || value === "false") return false;
  if (value === "true") return true;
  throw new Error(`${LAN_WRITES_VARIABLE} must be "true" or "false", got ${JSON.stringify(value)}`);
}

const under = (path: string, route: string) => path === route || path.startsWith(`${route}/`);

/**
 * The request path as routing sees it and as an upstream server would resolve
 * it (percent escapes, dot segments, repeated slashes), lower-cased because
 * connect matches mounts case-insensitively. A route is guarded if either form
 * falls under it.
 */
function pathForms(url: string): string[] {
  const raw = url.startsWith("/") ? url.split(/[?#]/)[0]! : new URL(url).pathname;
  const resolved = posix.normalize(decodeURIComponent(raw).replaceAll("\\", "/")).replace(/^\/+/, "/");
  return [raw.toLowerCase(), resolved.toLowerCase()];
}

function loopbackPeer(request: IncomingMessage): boolean {
  const peer = request.socket.remoteAddress?.replace(/^::ffff:/i, "");
  return peer === "::1" || Boolean(peer && /^127\.\d+\.\d+\.\d+$/.test(peer));
}

function loopbackHost(host: string): boolean {
  return LOOPBACK_HOSTS.includes(host.replace(/:\d+$/, "").toLowerCase());
}

/** A refusal reason, or undefined when the request may continue. */
function refusal(request: IncomingMessage, forms: string[], allowLanWrites: boolean): { status: 403 | 415; error: string } | undefined {
  const matches = (route: string) => forms.some((path) => under(path, route));
  const reading = request.method === "GET" || request.method === "HEAD";
  const access = matches(WORKSPACE_ACCESS_ROUTE);
  const write = !reading && GUARDED_PREFIXES.some(matches);
  if (!access && !write && !matches(LOCAL_HTML_ROUTE)) return;

  const { host, origin } = request.headers;
  const blocked = (reason: string) => ({
    status: 403 as const,
    error: access
      ? `Blocked: ${reason}. Workspace access management requires a local same-origin browser; ${LAN_WRITES_VARIABLE}=true never allows it.`
      : `Blocked: ${reason}. Changes and local file reads are limited to this machine at http://localhost; set ${LAN_WRITES_VARIABLE}=true to allow other devices.`,
  });
  if (!host) return blocked("the request names no host");
  if (origin !== undefined && origin !== `http://${host}`) return blocked(`cross-origin request from ${origin}`);
  if ((access || !allowLanWrites) && !(loopbackPeer(request) && loopbackHost(host)))
    return blocked(`request from ${request.socket.remoteAddress} to ${host} is not from this machine`);

  if (!write || !matches(PLAYGROUND_PREFIX) || matches(EXPORTS_ROUTE)) return;
  const type = request.headers["content-type"];
  const hasBody = Number(request.headers["content-length"] ?? 0) > 0 || request.headers["transfer-encoding"] !== undefined;
  if (type === undefined ? hasBody : type.split(";")[0]!.trim().toLowerCase() !== "application/json")
    return { status: 415, error: `${request.method} ${forms[0]} needs Content-Type: application/json, got ${type ?? "none"}` };
}

/**
 * The one check on who may change things. Register it before every other
 * middleware, in dev and in production: reads stay open to the network, writes
 * and local file reads are limited to this machine, and a page from another
 * origin can do neither.
 */
export function requestGuard({ allowLanWrites }: { allowLanWrites: boolean }): Middleware {
  return (request, response, next) => {
    let forms: string[];
    try {
      forms = pathForms(request.url ?? "/");
    } catch (error) {
      sendJson(response, 400, { error: `Malformed request path ${request.url}: ${(error as Error).message}` });
      return;
    }
    const refused = refusal(request, forms, allowLanWrites);
    if (refused) sendJson(response, refused.status, { error: refused.error });
    else next();
  };
}
