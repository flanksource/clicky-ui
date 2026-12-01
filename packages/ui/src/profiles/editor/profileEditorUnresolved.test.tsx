import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { ResolvedOperation } from "../../rpc/types";
import type { OperationsApiClient } from "../../rpc/useOperations";
import { configureProfiles } from "../profileApi";
import { ProfileEditor } from "./profileEditor";
import { testProfileSchema } from "./testSchema";

const action: ResolvedOperation = {
  path: "/api/v1/profiles/{id}",
  method: "put",
  operation: { operationId: "profile_update", responses: { "200": { description: "Updated" } } },
};

const client: OperationsApiClient = {
  async getOpenAPISpec() {
    return { openapi: "3.0.0", info: { title: "t", version: "1" }, paths: {} };
  },
  async executeCommand() {
    return { success: true, exit_code: 0 };
  },
  async submitForm() {
    return { success: true, exit_code: 0 };
  },
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

const spanDefaults = [{ name: "timestamp" }, { name: "duration_ms", type: "duration", unit: "ms" }];
const rawRow = { duration: 3000, traceID: "t1", spanID: "s1" };
// A column "+ Add" just created: named, typed, reading nothing yet.
const addedColumn = "column_7";

beforeAll(() => {
  configureProfiles({
    schema: {
      ...testProfileSchema,
      properties: {
        ...testProfileSchema.properties,
        spans: {
          type: "object",
          "x-clicky-default-columns": spanDefaults,
          properties: { durationMs: { type: "object", properties: { source: { type: "string" } } } },
        },
      },
    },
  });
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith("profile/sample/mapping"))
      return json({
        normalizedRows: [],
        availableColumns: spanDefaults,
        rows: [],
        resultColumns: [],
        document: { node: { kind: "table", columns: [], rows: [] } },
        unresolvedColumns: [{ name: addedColumn, reason: "no_source" }],
      });
    if (url.endsWith("profile/sample"))
      return json({ sampleId: "sample-1", columns: [], rows: [rawRow], mappingInputRows: [rawRow] });
    return json({ language: "sql", queryLabel: "SQL", defaultQuery: "SELECT 1" });
  }));
});

afterAll(() => vi.unstubAllGlobals());

it("saves a traces column read from a raw source field, which the service resolves", async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProfileEditor
        client={client}
        action={action}
        surfaceKey="profile-otel"
        initialValue={{
          profile: "otel",
          render: "traces",
          provider: { type: "opentelemetry", connection: "connection://otel", options: {} },
          columns: [{ name: "duration_ms", source: "duration" }],
        }}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />
    </QueryClientProvider>,
  );
  const save = await screen.findByRole("button", { name: "Save profile" });
  await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());
  expect(save).toBeEnabled();
  expect(screen.queryByText(/Columns require normalized sources/)).not.toBeInTheDocument();
});

it("says a just-added column has no source yet, without blocking save, and opens it from the warning", async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ProfileEditor
        client={client}
        action={action}
        surfaceKey="profile-otel"
        initialValue={{
          profile: "otel",
          render: "traces",
          provider: { type: "opentelemetry", connection: "connection://otel", options: {} },
          columns: [{ name: "duration_ms", source: "duration" }, { name: addedColumn, type: "string" }],
        }}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />
    </QueryClientProvider>,
  );
  const warning = await screen.findByRole("status", { name: "Unresolved columns" });
  expect(warning).toHaveTextContent(`${addedColumn} has no source yet`);
  expect(screen.getByRole("button", { name: "Save profile" })).toBeEnabled();

  fireEvent.click(within(warning).getByRole("button", { name: addedColumn }));

  expect(await screen.findByDisplayValue(addedColumn)).toBeInTheDocument();
});
