// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { gavelFetch, gavelRequest, type LaunchHttpError } from "./launch-client";

const endpoint = { url: async () => "http://localhost:9092" };

afterEach(() => vi.unstubAllGlobals());

it("requests a path from Gavel's own origin", async () => {
  const request = vi.fn(async () => new Response("ok"));
  vi.stubGlobal("fetch", request);

  await gavelFetch(endpoint, "/api/workspace/file?path=a.md");

  expect(request).toHaveBeenCalledWith(new URL("http://localhost:9092/api/workspace/file?path=a.md"), undefined);
});

it.each(["//evil.example/api", "http://evil.example/api", "/\\evil.example/api"])("refuses %s, which names another host", async (path) => {
  const request = vi.fn(async () => new Response("ok"));
  vi.stubGlobal("fetch", request);

  await expect(gavelFetch(endpoint, path)).rejects.toThrow(/is not a path on Gavel/);

  expect(request).not.toHaveBeenCalled();
});

it("carries the stack trace Gavel sent and never this process's own", async () => {
  const answers = [{ error: "refused" }, { error: "refused", stacktrace: "--- at gavel.go:1 run()" }];
  vi.stubGlobal("fetch", vi.fn(async () => Response.json(answers.shift(), { status: 422 })));
  const failure = () => gavelRequest(endpoint, "/api/launch").catch((error: LaunchHttpError) => error.diagnosticFields);

  expect(await failure()).not.toHaveProperty("stacktrace");
  expect(await failure()).toHaveProperty("stacktrace", "--- at gavel.go:1 run()");
});
