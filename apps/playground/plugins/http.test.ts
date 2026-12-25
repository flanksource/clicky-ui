// @vitest-environment node
import { createServer, type Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";

import { CaptainHttpError, CaptainUnreachableError } from "./captain-client";
import { errorEnvelope, HttpError, jsonRoute, readJsonBody, sendJson } from "./http";
import { LaunchHttpError } from "./launch-client";

let server: Server | undefined;
const logged: string[] = [];

afterEach(async () => {
  logged.length = 0;
  server?.closeAllConnections();
  await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
  server = undefined;
});

async function serve(handler: Parameters<typeof jsonRoute>[2]): Promise<string> {
  const route = jsonRoute({ error: (message) => logged.push(message) }, "test", handler);
  server = createServer((request, response) => route(request, response, () => response.writeHead(404).end()));
  await new Promise<void>((done) => server!.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no test address");
  return `http://127.0.0.1:${address.port}`;
}

async function post(body: string, limit?: number): Promise<{ status: number; body: unknown }> {
  const origin = await serve(async (request, response) => {
    sendJson(response, 200, await readJsonBody(request, limit === undefined ? {} : { limit }));
  });
  const response = await fetch(origin, { method: "POST", body });
  return { status: response.status, body: await response.json() };
}

describe("readJsonBody", () => {
  it("answers the parsed object, or an empty one for no body", async () => {
    expect(await post('{"a":1}')).toEqual({ status: 200, body: { a: 1 } });
  });

  it("treats an empty body as an empty object", async () => {
    expect(await post("")).toEqual({ status: 200, body: {} });
  });

  it.each([
    ["not json", "not valid JSON"],
    ["[1]", "must be a JSON object"],
    ["null", "must be a JSON object"],
  ])("answers 400 to %s", async (body, message) => {
    const result = await post(body);
    expect(result.status).toBe(400);
    expect((result.body as { error: string }).error).toContain(message);
  });

  it("answers 413 to a body over the limit", async () => {
    const result = await post(JSON.stringify({ text: "x".repeat(64) }), 16);
    expect(result).toEqual({ status: 413, body: { error: "request body exceeds the 16-byte limit" } });
  });
});

describe("errorEnvelope", () => {
  it.each([
    { name: "a client error", error: new HttpError("no such page", 404), status: 404 },
    { name: "a bug", error: new TypeError("undefined is not a function"), status: 500 },
    { name: "an unreachable Captain", error: new CaptainUnreachableError("http://captain", new Error("refused")), status: 502 },
    { name: "a Captain failure", error: new CaptainHttpError(500, "boom"), status: 502 },
    { name: "a missing Captain resource", error: new CaptainHttpError(404, "gone"), status: 404 },
    { name: "a Gavel refusal", error: new LaunchHttpError(409, "stale"), status: 409 },
    { name: "a Gavel crash", error: new LaunchHttpError(500, "panic"), status: 502 },
    { name: "an unavailable Gavel", error: new LaunchHttpError(503, "starting"), status: 503 },
  ])("answers $status for $name", ({ error, status }) => {
    expect(errorEnvelope(error)).toMatchObject({ status, body: { error: error.message } });
  });

  it("carries a Gavel failure's diagnostics", () => {
    const error = new LaunchHttpError(502, "Cannot reach Gavel");
    error.diagnostics = { message: "Cannot reach Gavel", context: [["Endpoint", "http://gavel"]], details: [{ label: "Response", value: "{}" }], stacktrace: "at x" };
    expect(errorEnvelope(error).body).toEqual({
      error: "Cannot reach Gavel",
      context: { Endpoint: "http://gavel" },
      details: [{ label: "Response", value: "{}" }],
      stacktrace: "at x",
    });
  });
});

describe("jsonRoute", () => {
  it("answers a thrown error as JSON and logs it", async () => {
    const origin = await serve(() => { throw new HttpError("nothing here", 404); });
    const response = await fetch(origin);
    expect([response.status, await response.json()]).toEqual([404, { error: "nothing here" }]);
    expect(logged).toEqual(["[test] GET 404 nothing here"]);
  });

  it("drops a connection whose response already started, so the client sees the failure", async () => {
    const origin = await serve(async (_request, response) => {
      response.writeHead(200);
      response.write("partial");
      await new Promise((done) => setTimeout(done, 20));
      throw new Error("stream broke");
    });
    await expect(fetch(origin).then((response) => response.text())).rejects.toThrow();
    expect(logged).toEqual(["[test] GET 500 stream broke"]);
  });
});
