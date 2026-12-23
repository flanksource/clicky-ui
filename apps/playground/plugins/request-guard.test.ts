// @vitest-environment node
import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";

import { requestGuard } from "./request-guard";

type Request = {
  method?: string;
  url?: string;
  peer?: string;
  host?: string;
  origin?: string;
  type?: string;
  length?: number;
  chunked?: boolean;
};
type Outcome = { status: number; error?: string };

/** Runs the guard over one request; status 200 means it passed the request on. */
function guarded(request: Request, allowLanWrites = false): Outcome {
  const { method = "POST", url = "/__playground/comments", peer = "127.0.0.1", host = "localhost:5274", origin, type, length, chunked } = request;
  const headers: Record<string, string> = { host };
  if (origin !== undefined) headers["origin"] = origin;
  if (type !== undefined) headers["content-type"] = type;
  if (length !== undefined) headers["content-length"] = String(length);
  if (chunked) headers["transfer-encoding"] = "chunked";
  const outcome: Outcome = { status: 200 };
  const response = {
    statusCode: 200,
    setHeader: () => undefined,
    end(body: string) {
      outcome.status = this.statusCode;
      outcome.error = (JSON.parse(body) as { error: string }).error;
    },
  };
  let passed = false;
  requestGuard({ allowLanWrites })(
    { method, url, headers, socket: { remoteAddress: peer } } as unknown as IncomingMessage,
    response as unknown as ServerResponse,
    () => { passed = true; },
  );
  expect(passed).toBe(outcome.status === 200);
  return outcome;
}

const LAN = "192.168.1.40";
const json = { type: "application/json", length: 2 };

describe("writes from this machine", () => {
  it.each(["127.0.0.1", "127.0.0.2", "::1", "::ffff:127.0.0.1"])("lets loopback peer %s write", (peer) => {
    expect(guarded({ peer, ...json })).toEqual({ status: 200 });
  });

  it.each(["localhost:5274", "127.0.0.1:5274", "[::1]:5274"])("accepts the loopback host %s with its own Origin", (host) => {
    expect(guarded({ host, origin: `http://${host}`, ...json })).toEqual({ status: 200 });
  });

  it("accepts a request with no Origin, as curl sends", () => {
    expect(guarded(json)).toEqual({ status: 200 });
  });
});

describe("writes from elsewhere", () => {
  it.each([LAN, "::ffff:192.168.1.40", "fe80::1", "10.0.0.3"])("answers 403 naming the setting for LAN peer %s", (peer) => {
    const outcome = guarded({ peer, ...json });
    expect(outcome.status).toBe(403);
    expect(outcome.error).toContain("PLAYGROUND_ALLOW_LAN_WRITES=true");
  });

  it("lets a LAN peer read", () => {
    for (const method of ["GET", "HEAD"])
      expect(guarded({ method, peer: LAN, url: "/__playground/comments?page=welcome" })).toEqual({ status: 200 });
  });

  it.each(["http://evil.example", "http://localhost:9999", "https://localhost:5274", "null"])("refuses the foreign Origin %s from a loopback peer", (origin) => {
    const outcome = guarded({ origin, ...json });
    expect(outcome.status).toBe(403);
    expect(outcome.error).toContain("cross-origin");
  });

  it("refuses a loopback peer that names another host, as a tunnel or a rebound DNS name does", () => {
    expect(guarded({ host: "evil.example:5274", origin: "http://evil.example:5274", ...json }).status).toBe(403);
    expect(guarded({ host: "my-machine.local:5274", ...json }).status).toBe(403);
  });

  it.each([
    "/__playground/comments",
    "/__Playground/Comments",
    "//__playground/comments",
    "/__playground/%63omments",
    "/assets/../__playground/comments",
    "http://localhost:5274/__playground/comments",
    "/gavel-edit-api/api/file",
    "/oipa-api/api/v1/items",
    "/GAVEL-EDIT-API/api/file",
  ])("guards writes to %s", (url) => {
    expect(guarded({ peer: LAN, url, ...json }).status).toBe(403);
  });

  it.each(["PUT", "PATCH", "DELETE", "OPTIONS"])("guards %s like POST", (method) => {
    expect(guarded({ method, peer: LAN }).status).toBe(403);
  });

  it("leaves paths outside the playground API alone", () => {
    expect(guarded({ peer: LAN, url: "/@vite/anything" })).toEqual({ status: 200 });
    expect(guarded({ peer: LAN, url: "/__playground-adjacent" })).toEqual({ status: 200 });
  });
});

describe("JSON routes", () => {
  it.each(["text/plain", "text/plain;charset=UTF-8", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x"])("refuses %s with 415", (type) => {
    const outcome = guarded({ type, length: 2 });
    expect(outcome.status).toBe(415);
    expect(outcome.error).toContain("application/json");
  });

  it("refuses a body that names no content type", () => {
    expect(guarded({ length: 2 }).status).toBe(415);
    expect(guarded({ chunked: true }).status).toBe(415);
  });

  it("accepts a JSON body with parameters, and a request with no body", () => {
    expect(guarded({ type: "application/json; charset=utf-8", length: 2 })).toEqual({ status: 200 });
    expect(guarded({ url: "/__playground/agent-runs/runs/run-1/stop", length: 0 })).toEqual({ status: 200 });
    expect(guarded({ method: "DELETE", url: "/__playground/comments/abc" })).toEqual({ status: 200 });
  });

  it("lets exports upload binary bodies, and proxies pass their own types through", () => {
    expect(guarded({ method: "PUT", url: "/__playground/exports/card.png", type: "image/png", length: 4 })).toEqual({ status: 200 });
    expect(guarded({ url: "/gavel-edit-api/api/file", type: "text/plain", length: 4 })).toEqual({ status: 200 });
    expect(guarded({ url: "/oipa-api/upload", type: "application/octet-stream", length: 4 })).toEqual({ status: 200 });
  });
});

describe("opting LAN devices in", () => {
  it("lets a LAN peer write and read local HTML", () => {
    expect(guarded({ peer: LAN, host: "my-machine.local:5274", origin: "http://my-machine.local:5274", ...json }, true)).toEqual({ status: 200 });
    expect(guarded({ method: "GET", peer: LAN, url: "/__playground/external-pages/html?page=a&url=b" }, true)).toEqual({ status: 200 });
  });

  it("still refuses a cross-origin request and a non-JSON body", () => {
    expect(guarded({ peer: LAN, origin: "http://evil.example", ...json }, true).status).toBe(403);
    expect(guarded({ peer: LAN, type: "text/plain", length: 2 }, true).status).toBe(415);
  });

  it.each([
    "/__playground/gavel/api/workspace/access",
    "/__playground/gavel/api/workspace/access/preview",
    "/__playground/gavel/api/workspace/%61ccess",
    "/__playground/gavel//api/workspace//access/events",
    "/__playground/gavel/api/workspace/files/../access",
    "/__playground/gavel/api/workspace/files/%2e%2e/access",
    "/__playground/GAVEL/api/workspace/access",
  ])("never opens workspace access at %s to another device", (url) => {
    for (const method of ["GET", "POST"])
      expect(guarded({ method, url, peer: LAN, ...json }, true).status).toBe(403);
  });
});

describe("workspace access and local HTML", () => {
  const access = "/__playground/gavel/api/workspace/access";
  const html = "/__playground/external-pages/html?page=a&url=file%3A%2F%2F%2Fx.html";

  it("allows workspace access only to a local same-origin request", () => {
    expect(guarded({ method: "GET", url: access })).toEqual({ status: 200 });
    expect(guarded({ method: "GET", url: access, peer: LAN }).status).toBe(403);
    expect(guarded({ method: "GET", url: access, host: "evil.example" }).status).toBe(403);
    expect(guarded({ method: "GET", url: access, origin: "http://evil.example" }).status).toBe(403);
  });

  it("blocks the local HTML read for a LAN peer and a foreign page", () => {
    expect(guarded({ method: "GET", url: html })).toEqual({ status: 200 });
    expect(guarded({ method: "GET", url: html, peer: LAN }).status).toBe(403);
    expect(guarded({ method: "GET", url: html, origin: "null" }).status).toBe(403);
  });

  it("answers 400 to a path that cannot be decoded", () => {
    expect(guarded({ url: "/__playground/%E0%A4%A", peer: LAN }).status).toBe(400);
  });
});
