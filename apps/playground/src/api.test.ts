import { afterEach, describe, expect, it, vi } from "vitest";
import { normalizeErrorDiagnostics } from "@flanksource/clicky-ui";
import { ApiError, errorMessage, requestJson } from "./api";

afterEach(() => vi.unstubAllGlobals());

const failure = (run: Promise<unknown>) => run.then(() => { throw new Error("expected the request to fail"); }, (cause: unknown) => cause);

describe("requestJson", () => {
  it("returns the parsed JSON body", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ pages: ["a"] })));
    await expect(requestJson("/__playground/pages")).resolves.toEqual({ pages: ["a"] });
  });

  it("keeps the server's diagnostics, the request identity and the raw body of a failed request", async () => {
    const body = { error: "Storage unavailable", hint: "Start gavel" };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json(body, { status: 503 })));
    const error = await failure(requestJson("/__playground/comments", { method: "POST" }));
    expect({ isApiError: error instanceof ApiError, status: (error as ApiError).status }).toEqual({ isApiError: true, status: 503 });
    expect(normalizeErrorDiagnostics(error)).toMatchObject({
      message: "Storage unavailable",
      context: expect.arrayContaining([["Hint", "Start gavel"], ["Method", "POST"], ["Endpoint", "/__playground/comments"], ["Status", "503"]]),
      details: expect.arrayContaining([{ label: "Response", value: JSON.stringify(body) }]),
    });
  });

  it("names the request when a failed response carries no error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({}, { status: 500 })));
    const error = await failure(requestJson("/__playground/connections"));
    expect((error as Error).message).toBe("GET /__playground/connections failed (500)");
  });

  it("reports a response that is not JSON with its body", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>app</html>", { headers: { "content-type": "text/html" } })));
    const error = await failure(requestJson("/__playground/unknown"));
    expect(normalizeErrorDiagnostics(error)).toMatchObject({
      message: "The playground API returned a non-JSON response. Start a live playground server.",
      details: [{ label: "Response", value: "<html>app</html>" }],
    });
  });

  it("lets a caller word the non-JSON failure and check the shape of the answer", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("nope", { status: 502 })));
    const worded = await failure(requestJson("/x", undefined, { nonJson: status => `Gateway said ${status}` }));
    expect((worded as Error).message).toBe("Gateway said 502");

    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ rows: 1 })));
    const shaped = await failure(requestJson("/x", undefined, { invalid: () => "Answer has no items" }));
    expect((shaped as Error).message).toBe("Answer has no items");
  });

  it("attaches the endpoint to network failures and leaves an abort as it is", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const error = await failure(requestJson("/x", undefined, { subject: "Repository request" }));
    expect(normalizeErrorDiagnostics(error)).toMatchObject({ message: "Repository request failed: Failed to fetch", context: [["Method", "GET"], ["Endpoint", "/x"]] });

    const aborted = new DOMException("aborted", "AbortError");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(aborted));
    await expect(requestJson("/x")).rejects.toBe(aborted);
  });
});

it("words any thrown value", () => {
  expect([errorMessage(new Error("boom")), errorMessage("text")]).toEqual(["boom", "text"]);
});
