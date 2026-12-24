import { render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it } from "vitest";
import type { OpenAPISpec } from "./types";
import type { OperationsApiClient } from "./useOperations";
import { EntityExplorerApp } from "./EntityExplorerApp";
import { useMemoryRouter } from "./router";
import { RouterProvider } from "./RouterProvider";
import { ThemeProvider } from "../hooks/theme-provider";

const spec: OpenAPISpec = {
  openapi: "3.0.0",
  info: { title: "test", version: "1" },
  "x-clicky": {
    surfaces: [
      { key: "widgets", entity: "widget", title: "Widgets" },
      { key: "gadgets", entity: "gadget", title: "Gadgets" },
    ],
  },
  paths: {
    "/api/v1/widgets": {
      get: {
        operationId: "widget_list",
        tags: ["widget"],
        responses: {},
        "x-clicky": { surface: "widgets", verb: "list", scope: "collection" },
        parameters: [{ name: "connection", in: "query", schema: { type: "string" } }],
      },
    },
    "/api/v1/gadgets": {
      get: {
        operationId: "gadget_list",
        tags: ["gadget"],
        responses: {},
        "x-clicky": { surface: "gadgets", verb: "list", scope: "collection" },
        parameters: [{ name: "connection", in: "query", schema: { type: "string" } }],
      },
    },
  },
};

function renderExplorer(path: string, surfaceLockedValues: (key: string) => Record<string, string> | undefined) {
  const calls: Array<{ path: string; params: Record<string, string> }> = [];
  const lookups: Array<Record<string, string>> = [];
  const client: OperationsApiClient = {
    getOpenAPISpec: () => Promise.resolve(spec),
    executeCommand: (requestPath, _method, params) => {
      calls.push({ path: requestPath, params: params as Record<string, string> });
      return Promise.resolve({ success: true, exit_code: 0, contentType: "application/json", stdout: "[]" });
    },
    lookupFilters: (_path, _method, params) => {
      lookups.push(params as Record<string, string>);
      return Promise.resolve({ filters: {} });
    },
  };
  function Harness() {
    const adapter = useMemoryRouter(path);
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return (
      <ThemeProvider defaultTheme="light">
        <QueryClientProvider client={queryClient}>
          <RouterProvider adapter={adapter}>
            <EntityExplorerApp client={client} surfaceLockedValues={surfaceLockedValues} />
          </RouterProvider>
        </QueryClientProvider>
      </ThemeProvider>
    );
  }
  render(<Harness />);
  return Object.assign(calls, { lookups });
}

describe("EntityExplorerApp surfaceLockedValues", () => {
  beforeEach(() => window.history.replaceState(null, "", "/"));

  it("sends the host's pinned values on the surface's list request", async () => {
    const calls = renderExplorer("/widgets", (key) => (key === "widgets" ? { connection: "connection://OS" } : undefined));
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(calls[0]?.path).toBe("/api/v1/widgets");
    expect(calls[0]?.params.connection).toBe("connection://OS");
  });

  it("sends a pinned value the operation does not declare on the list request and its filter lookup", async () => {
    const calls = renderExplorer("/widgets", () => ({ __connection: "connection://OS" }));
    await waitFor(() => {
      expect(calls.length).toBeGreaterThan(0);
      expect(calls.lookups.length).toBeGreaterThan(0);
    });
    expect(calls[0]?.params).toEqual({ __connection: "connection://OS" });
    expect(calls.lookups[0]).toEqual({ __connection: "connection://OS" });
  });

  it("offers no filter control for a pinned value the operation does not declare", async () => {
    const calls = renderExplorer("/widgets", () => ({ __connection: "connection://OS" }));
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(document.body.textContent).not.toContain("connection");
    expect(window.location.search).toBe("");
  });

  it("leaves a surface the host pins nothing for unfiltered", async () => {
    const calls = renderExplorer("/gadgets", (key) => (key === "widgets" ? { connection: "connection://OS" } : undefined));
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(calls[0]?.params.connection).toBeUndefined();
  });
});
