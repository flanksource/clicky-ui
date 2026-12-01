import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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

const browserDescriptor = {
  language: "sql",
  queryLabel: "SQL",
  defaultQuery: "SELECT 1",
};

const sampledColumn = "service_name";
const sampleResponse = {
  sampleId: "sample-1",
  columns: [{ name: sampledColumn, type: "string" }],
  rows: [{ [sampledColumn]: "checkout" }],
  mappingInputRows: [{ [sampledColumn]: "checkout" }],
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

// The Preview pane maps the sample through the service and shows its rendered document.
const mappingResponse = {
  normalizedRows: sampleResponse.mappingInputRows,
  availableColumns: [],
  rows: sampleResponse.rows,
  resultColumns: [],
  document: {
    version: 1,
    node: {
      kind: "table",
      columns: [{ name: sampledColumn, label: sampledColumn }],
      rows: [{ cells: { [sampledColumn]: { kind: "text", text: "checkout", plain: "checkout" } } }],
    },
  },
};

const sampleFetch = vi.fn(async (input: RequestInfo | URL) => {
  const url = String(input);
  if (url.endsWith("profile/sample/mapping")) return json(mappingResponse);
  return url.endsWith("profile/sample") ? json(sampleResponse) : json(browserDescriptor);
});

const defaultSampleFetch = sampleFetch.getMockImplementation()!;
afterEach(() => sampleFetch.mockImplementation(defaultSampleFetch));

const sampleCalls =() => sampleFetch.mock.calls.filter(([input]) => String(input).endsWith("profile/sample"));

function renderEditor() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ProfileEditor
        client={client}
        action={action}
        surfaceKey="profile-logs"
        initialValue={{
          profile: "Logs",
          provider: { type: "sql", connection: "connection://warehouse", options: {} },
          query: "SELECT 1",
          columns: [{ name: "observed_at", type: "datetime" }],
        }}
        onClose={vi.fn()}
        onSuccess={vi.fn()}
      />
    </QueryClientProvider>,
  );
}

describe("ProfileEditor header Run action", () => {
  beforeAll(() => {
    configureProfiles({ schema: testProfileSchema });
    vi.stubGlobal("fetch", sampleFetch);
  });

  beforeEach(() => sampleFetch.mockClear());

  it("offers Run in the top-right action area immediately before Save profile on the Source section, and not inside the Profile query card", async () => {
    renderEditor();
    fireEvent.click(await screen.findByRole("button", { name: /Query, conditions, sample/ }));

    const save = screen.getByRole("button", { name: "Save profile" });
    const header = save.closest("header");
    expect(header).not.toBeNull();
    const run = await within(header as HTMLElement).findByRole("button", { name: "Run" });
    const actions = Array.from((header as HTMLElement).querySelectorAll("button"));
    expect(actions.indexOf(run) + 1).toBe(actions.indexOf(save));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Profile query" })).toBeInTheDocument());
    const card = screen.getByRole("heading", { name: "Profile query" }).parentElement?.parentElement;
    expect(within(card as HTMLElement).queryByRole("button", { name: "Run" })).toBeNull();
  });

  it("offers Run immediately before Save profile on Columns, and Run fetches a sample through the editor's sample request and discovers its fields", async () => {
    renderEditor();
    fireEvent.click(await screen.findByRole("button", { name: /Columns/ }));

    const save = screen.getByRole("button", { name: "Save profile" });
    const header = save.closest("header") as HTMLElement;
    const run = within(header).getByRole("button", { name: "Run" });
    const actions = Array.from(header.querySelectorAll("button"));
    expect(actions.indexOf(run) + 1).toBe(actions.indexOf(save));
    expect(sampleCalls()).toHaveLength(0);

    fireEvent.click(run);

    await waitFor(() => expect(sampleCalls()).toHaveLength(1));
    const [, init] = sampleCalls()[0]!;
    expect(JSON.parse(String(init?.body))).toMatchObject({
      profile: { profile: "Logs", provider: { type: "sql" }, query: "SELECT 1" },
    });
    expect(await screen.findByText(/1 sampled rows/)).toBeInTheDocument();
    expect((await screen.findAllByRole("button", { name: new RegExp(sampledColumn) })).length).toBeGreaterThan(0);
  });

  it("shows the server's error message, not its raw JSON body, when the sample fails", async () => {
    const failure = "provider \"opentelemetry\" failed: ping response: 429";
    sampleFetch.mockImplementation(async (input) =>
      String(input).endsWith("profile/sample")
        ? new Response(JSON.stringify({ context: { operation: "profile.sample" }, error: failure }), { status: 500 })
        : json(browserDescriptor),
    );
    renderEditor();
    fireEvent.click(await screen.findByRole("button", { name: /Columns/ }));
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    expect(await screen.findByText(failure)).toBeInTheDocument();
  });

  it("does not offer Run on sections with no sample or query to run", async () => {
    renderEditor();
    await screen.findByRole("button", { name: "Save profile" });
    expect(screen.queryByRole("button", { name: "Run" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Parameters/ }));
    expect(screen.queryByRole("button", { name: "Run" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Processors/ }));
    expect(screen.queryByRole("button", { name: "Run" })).toBeNull();
  });
});

describe("ProfileEditor source placement", () => {
  beforeAll(() => {
    configureProfiles({ schema: testProfileSchema });
    vi.stubGlobal("fetch", sampleFetch);
  });

  it("shows the Source card on General, ahead of the General options", async () => {
    renderEditor();
    const source = await screen.findByRole("heading", { name: "Source" });
    const options = screen.getByRole("heading", { name: "General options" });
    expect(source.compareDocumentPosition(options) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("combobox", { name: /Provider type/ })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Connection" })).toBeInTheDocument();
  });

  it("leaves the query section without a Source card, under the renamed Query entry, and marks General for a missing provider", async () => {
    renderEditor();
    fireEvent.click(await screen.findByRole("button", { name: /Query, conditions, sample/ }));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Profile query" })).toBeInTheDocument());
    expect(screen.queryByRole("heading", { name: "Source" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: /Provider type/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Source & Query/ })).toBeNull();
  });

  it("says the preview failed in the Preview header rather than that it updates as you edit", async () => {
    const failure = { error: "the mapping preview request is larger than the 2.0M limit", code: "payload_too_large" };
    sampleFetch.mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("profile/sample/mapping")) return new Response(JSON.stringify(failure), { status: 413 });
      return url.endsWith("profile/sample") ? json(sampleResponse) : json(browserDescriptor);
    });
    renderEditor();
    fireEvent.click(await screen.findByRole("button", { name: /Columns/ }));
    fireEvent.click(screen.getByRole("button", { name: "Run" }));

    expect(await screen.findByText("1 sampled rows · preview failed")).toBeInTheDocument();
    expect(screen.queryByText(/updates as you edit/)).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent(failure.error);
  });
});
