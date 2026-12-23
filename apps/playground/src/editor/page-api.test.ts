import { normalizeErrorDiagnostics } from "@flanksource/clicky-ui";
import { afterEach, expect, it, vi } from "vitest";
import { fetchFolders, PageApiError } from "./page-api";

afterEach(() => vi.unstubAllGlobals());

const answer = async (response: Response) => {
  vi.stubGlobal("fetch", vi.fn(async () => response));
  return fetchFolders().catch((cause: unknown) => cause);
};

it("keeps the server's words, the status and the diagnostics of a refused page request", async () => {
  const error = await answer(Response.json({ error: 'folder "designs" does not exist' }, { status: 404 }));

  expect(error).toBeInstanceOf(PageApiError);
  expect({ message: (error as PageApiError).message, missing: (error as PageApiError).missing }).toEqual({ message: 'folder "designs" does not exist', missing: true });
  expect(normalizeErrorDiagnostics(error)?.context).toEqual(expect.arrayContaining([["Method", "GET"], ["Status", "404"]]));
});

it("does not take a server without the route for a missing page", async () => {
  const error = await answer(new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain" } }));

  expect(error).not.toBeInstanceOf(PageApiError);
  expect((error as Error).message).toContain("require a live playground server");
});
