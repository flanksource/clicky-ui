import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type {
  LookupFetcher,
  PostExtension,
  PostExtensionContext,
} from "../../components/json-schema-form-types";
import { configureProfiles } from "../profileApi";
import { ProfileGeneralSection, ProfileQuerySection, ProfileSourceCard } from "./profileEditorSections";
import { testProfileSchema } from "./testSchema";

describe("ProfileGeneralSection", () => {
  it("selects and restores the traces render mode without changing the source", () => {
    const draft = { profile: "Service traces", provider: { type: "opentelemetry" }, render: "traces" };
    const onChange = vi.fn();
    render(<ProfileGeneralSection draft={draft} onChange={onChange} />);
    const mode = screen.getByRole("combobox", { name: "Render mode" });
    expect(mode).toHaveValue("traces");
    fireEvent.change(mode, { target: { value: "logs" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...draft, render: "logs" });
    fireEvent.change(mode, { target: { value: "traces" } });
    expect(onChange).toHaveBeenLastCalledWith(draft);
  });
});

describe("ProfileSourceCard", () => {
  beforeAll(() => configureProfiles({ schema: testProfileSchema }));
  // A draft with unwrap rules asks the server to preview them; most tests here
  // are about something else, so that answer is empty unless a test sets one.
  beforeEach(() => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ previews: [], sampled: 0 }), { status: 200 }))));
  afterEach(() => vi.unstubAllGlobals());

  it("renders provider.connection as a saved connection picker scoped by provider type", async () => {
    const lookupFetcher = vi.fn<LookupFetcher>(async () => [
      { value: "connection://warehouse", label: "warehouse (postgres)" },
    ]);

    render(
      <ProfileSourceCard
        draft={{ profile: "Logs", provider: { type: "sql" } }}
        lookupFetcher={lookupFetcher}
        indexFields={[]} sampleRows={[]}
        onChange={vi.fn()}
      />,
    );

    const picker = screen.getByRole("combobox", { name: "Connection" });
    fireEvent.focus(picker);

    await waitFor(() =>
      expect(lookupFetcher).toHaveBeenCalledWith({
        descriptor: expect.objectContaining({
          url: "/api/v1/connection",
          filter: "connection",
        }),
        query: "",
        rootValue: expect.objectContaining({
          connection: "",
          provider: { type: "sql" },
        }),
      }),
    );
    expect(
      await screen.findByRole("option", { name: "warehouse (postgres)" }),
    ).toBeInTheDocument();
  });

  it("renders the inline address beside the connection picker and keeps the other options when it is edited", () => {
    const options = { index: "logs-*", address: "" };
    const draft = { profile: "Logs", provider: { type: "opensearch", options } };
    const onChange = vi.fn();
    render(<ProfileSourceCard draft={draft} indexFields={[]} sampleRows={[]} onChange={onChange} />);
    const address = screen.getByRole("textbox", { name: "Address" });
    const sourceCard = screen.getByRole("combobox", { name: "Connection" }).closest("section");
    expect(sourceCard).toContainElement(address);
    expect(screen.getAllByRole("textbox", { name: "Address" })).toHaveLength(1);

    const inlineURL = "https://search.example.test";
    fireEvent.change(address, { target: { value: inlineURL } });
    expect(onChange).toHaveBeenLastCalledWith({ ...draft, provider: { ...draft.provider, options: { ...options, address: inlineURL } } });
  });

  it("lays provider type, connection and inline address out as one inline label/value column", () => {
    const draft = { profile: "Logs", provider: { type: "opensearch", options: { index: "logs-*", address: "" } } };
    render(<ProfileSourceCard draft={draft} indexFields={[]} sampleRows={[]} onChange={vi.fn()} />);

    const gridOf = (name: string) => screen.getByText(name, { selector: "label span" }).closest("[style*='grid-template-columns']");
    const grid = gridOf("Connection");
    expect(grid).not.toBeNull();
    expect(grid).toHaveStyle({ gridTemplateColumns: "fit-content(40ch) minmax(0, 600px)" });
    expect(gridOf("Provider type")).toBe(grid);
    expect(gridOf("Address")).toBe(grid);
  });

  it("edits the provider type through the same form and keeps the connection and options", () => {
    const draft = { profile: "Logs", provider: { type: "opensearch", options: { index: "logs-*" } } };
    const onChange = vi.fn();
    render(<ProfileSourceCard draft={draft} indexFields={[]} sampleRows={[]} onChange={onChange} />);

    const typeField = screen.getByRole("combobox", { name: /Provider type/ }).parentElement as HTMLElement;
    fireEvent.click(within(typeField).getByRole("button", { name: "Toggle options" }));
    fireEvent.mouseDown(screen.getByRole("option", { name: /sql/ }));
    expect(onChange).toHaveBeenLastCalledWith({ ...draft, provider: { ...draft.provider, type: "sql" } });
  });

  it("clearing the provider type leaves it empty rather than throwing", () => {
    const draft = { profile: "Logs", provider: { type: "opensearch", options: { index: "logs-*" } } };
    const onChange = vi.fn();
    render(<ProfileSourceCard draft={draft} indexFields={[]} sampleRows={[]} onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /Clear Provider type/ }));
    expect(onChange).toHaveBeenLastCalledWith({ ...draft, provider: { ...draft.provider, type: "" } });
  });

  it("hands host widgets the whole draft as their root, with the option's own path", () => {
    const seen: Record<string, PostExtensionContext | undefined> = {};
    const probe: PostExtension = (field, nodes, ctx) => {
      if (field.schema.title) seen[field.schema.title] = ctx;
      return nodes;
    };
    configureProfiles({ schema: testProfileSchema, formExtensions: { post: [probe] } });
    const draft = {
      profile: "Traces",
      params: [{ name: "namespace", template: "{value}-api" }],
      provider: { type: "opensearch", options: { index: "traces-*", address: "" } },
    };
    const onChange = vi.fn();
    try {
      render(<ProfileSourceCard draft={draft} indexFields={[]} sampleRows={[]} onChange={onChange} />);
    } finally {
      configureProfiles({ schema: testProfileSchema });
    }

    expect(seen.Address).toMatchObject({ rootValue: draft, instancePath: "/provider/options/address" });
    seen.Address?.onRootChange?.({ ...draft, profile: "Address" });
    expect(onChange).toHaveBeenLastCalledWith({ ...draft, profile: "Address" });
  });

  describe("index field pickers", () => {
    const indexFields = [
      { name: "@timestamp", types: ["date"] },
      { name: "trace_id", types: ["keyword"] },
      { name: "process.tags", types: ["nested"] },
    ];
    const draft = {
      profile: "Traces",
      provider: { type: "opentelemetry", options: { dateField: "@timestamp", unwrap: [{ field: "process.tags", as: "key_values" }] } },
    };
    const optionTexts = () => screen.getAllByRole("option").map((option) => option.textContent);

    it("offers the index's fields with their types for a source field, and a pick commits", () => {
      const onChange = vi.fn();
      render(<ProfileSourceCard draft={draft} indexFields={indexFields} sampleRows={[]} onChange={onChange} />);

      const date = screen.getByRole("combobox", { name: "Date field" });
      fireEvent.click(within(date.parentElement as HTMLElement).getByRole("button", { name: "Toggle options" }));
      expect(optionTexts()).toEqual([
        expect.stringMatching(/^@timestampdate$/),
        expect.stringMatching(/^process\.tagsnested$/),
        expect.stringMatching(/^trace_idkeyword$/),
      ]);
      fireEvent.mouseDown(screen.getByRole("option", { name: /trace_id/ }));
      expect(onChange).toHaveBeenLastCalledWith({
        ...draft,
        provider: { ...draft.provider, options: { ...draft.provider.options, dateField: "trace_id" } },
      });
    });

    it("commits a typed value that is not an index field", () => {
      const onChange = vi.fn();
      render(<ProfileSourceCard draft={draft} indexFields={indexFields} sampleRows={[]} onChange={onChange} />);

      const date = screen.getByRole("combobox", { name: "Date field" });
      fireEvent.change(date, { target: { value: "startTime" } });
      fireEvent.keyDown(date, { key: "Enter" });
      expect(onChange).toHaveBeenLastCalledWith({
        ...draft,
        provider: { ...draft.provider, options: { ...draft.provider.options, dateField: "startTime" } },
      });
    });

    it("offers the same fields for an unwrap rule's field, merged with sampled keys the mapping does not list", () => {
      render(
        <ProfileSourceCard
          draft={draft}
          indexFields={indexFields}
          sampleRows={[{ process: { tags: [] }, tags: [{ key: "k", value: "v" }] }]}
          onChange={vi.fn()}
        />,
      );
      const field = document.getElementById("jsf-profile_2d_source-unwrap-0-field") as HTMLInputElement;
      fireEvent.click(within(field.parentElement as HTMLElement).getByRole("button", { name: "Toggle options" }));
      expect(optionTexts()).toEqual([
        expect.stringMatching(/^@timestampdate$/),
        // The index's type wins over the sampled one.
        expect.stringMatching(/^process\.tagsnested$/),
        expect.stringMatching(/^tagsarray · sampled$/),
        expect.stringMatching(/^trace_idkeyword$/),
      ]);
    });

    it("offers them for a field list too", () => {
      render(<ProfileSourceCard draft={draft} indexFields={indexFields} sampleRows={[]} onChange={vi.fn()} />);
      const status = screen.getByRole("combobox", { name: "Status fields" });
      fireEvent.click(within(status.closest("[data-jsf-control]") as HTMLElement).getAllByRole("button", { name: "Toggle options" })[0]!);
      expect(optionTexts()).toContain("trace_idkeyword");
    });

    it("stays a plain typed field with a hint until there are index fields to offer", () => {
      render(<ProfileSourceCard draft={draft} indexFields={[]} sampleRows={[]} onChange={vi.fn()} />);
      const date = screen.getByRole("textbox", { name: "Date field" });
      expect(date).toHaveValue("@timestamp");
      expect(screen.getAllByText(/fill in once a connection and index are chosen/).length).toBeGreaterThan(0);
    });
  });

  describe("unwrap fields", () => {
    const tags = [{ key: "service.name", value: "checkout" }];
    const unwrapDraft = (rules: unknown[]) => ({
      profile: "Traces",
      provider: { type: "opentelemetry", options: { unwrap: rules } },
    });
    const sampleRows = [{ traceId: "t1", process: { serviceName: "api", tags } }];
    // A table cell has no label of its own; its column header names it.
    const fieldInput = () => document.getElementById("jsf-profile_2d_source-unwrap-0-field") as HTMLInputElement;

    it("offers the sampled field paths in the Field picker, and a typed path still commits", () => {
      const draft = unwrapDraft([{ field: "process.tags", as: "key_values" }]);
      const onChange = vi.fn();
      render(<ProfileSourceCard draft={draft} indexFields={[]} sampleRows={sampleRows} onChange={onChange} />);

      const field = fieldInput();
      fireEvent.click(within(field.parentElement as HTMLElement).getByRole("button", { name: "Toggle options" }));
      expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
        expect.stringContaining("process.serviceName"),
        expect.stringContaining("process.tags"),
        expect.stringContaining("traceId"),
      ]);
      fireEvent.mouseDown(screen.getByRole("option", { name: /process\.serviceName/ }));
      expect(onChange).toHaveBeenLastCalledWith(unwrapDraft([{ field: "process.serviceName", as: "key_values" }]));

      fireEvent.change(field, { target: { value: "custom.path.*" } });
      fireEvent.keyDown(field, { key: "Enter" });
      expect(onChange).toHaveBeenLastCalledWith(unwrapDraft([{ field: "custom.path.*", as: "key_values" }]));
    });

    it("keeps the Field a plain text input when nothing has been sampled", () => {
      render(<ProfileSourceCard draft={unwrapDraft([{ field: "process.tags", as: "key_values" }])} indexFields={[]} sampleRows={[]} onChange={vi.fn()} />);
      expect(fieldInput()).toHaveValue("process.tags");
      expect(fieldInput()).not.toHaveAttribute("role", "combobox");
    });

    // The preview is the server's: it reads the documents without the rules and
    // runs the rules through the same unwrap the provider uses, so the card never
    // unwraps anything itself and cannot unwrap what the sample already did.
    const previewRequests = () => unwrapFetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)));
    const unwrapFetch = vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>();
    const answer = (body: unknown, status = 200) =>
      unwrapFetch.mockImplementation(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
    const rule = { field: "process.tags", as: "key_values" };
    const renderPreview = (rules: unknown[] = [rule], rows: Record<string, unknown>[] = sampleRows) =>
      render(<ProfileSourceCard draft={unwrapDraft(rules)} indexFields={[]} sampleRows={rows} onChange={vi.fn()} />);
    const card = (field = "process.tags") => waitFor(() => expect(document.querySelector(`[data-unwrap-preview="${field}"]`)).not.toBeNull()).then(() => document.querySelector<HTMLElement>(`[data-unwrap-preview="${field}"]`)!);

    beforeEach(() => {
      unwrapFetch.mockReset();
      answer({ previews: [], sampled: 0 });
      vi.stubGlobal("fetch", unwrapFetch);
    });

    it("asks the server to preview the draft, rules included, and shows the field before and after unwrapping", async () => {
      answer({
        sampled: 20,
        previews: [{ rule, status: "applied", row: 0, before: tags, after: { "service.name": "checkout" } }],
      });
      renderPreview();

      const preview = await within(await card()).findByText("Sampled row 1").then((row) => row.closest<HTMLElement>("[data-unwrap-preview]")!);
      const [now, after] = within(preview).getAllByText(/\{|\[/, { selector: "pre" });
      expect(JSON.parse(now!.textContent!)).toEqual(tags);
      expect(JSON.parse(after!.textContent!)).toEqual({ "service.name": "checkout" });
      expect(unwrapFetch).toHaveBeenCalledWith("/api/v1/profile/sample/unwrap", expect.objectContaining({ method: "POST" }));
      expect(previewRequests()[0].profile.provider.options.unwrap).toEqual([rule]);
    });

    it("shows the server's error text inline, verbatim, when the value is not the declared shape", async () => {
      const error = 'unwrap "process.tags" as key_values: expected a list of {key, value} entries, got map[string]interface {}';
      answer({ sampled: 20, previews: [{ rule, status: "failed", row: 0, before: { not: "a list" }, error }] });
      renderPreview();

      expect(await screen.findByRole("alert")).toHaveTextContent(error);
      expect(JSON.parse(within(await card()).getAllByText(/\{/, { selector: "pre" })[0]!.textContent!)).toEqual({ not: "a list" });
    });

    it("never unwraps a row itself, so a row the server already unwrapped is not an error", async () => {
      answer({ sampled: 20, previews: [{ rule, status: "applied", row: 0, before: tags, after: { "service.name": "checkout" } }] });
      renderPreview([rule], [{ process: { tags: { "service.name": "checkout" } } }]);

      await card();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(document.body).not.toHaveTextContent("got map");
    });

    it("says how many documents the server looked at when none carries the field", async () => {
      const missing = { field: "missing", as: "json" };
      answer({ sampled: 20, previews: [{ rule: missing, status: "missing", row: 0 }] });
      renderPreview([missing]);

      expect(await screen.findByText("None of the 20 sampled rows carries this field.")).toBeInTheDocument();
    });

    it("shows an invalid rule's message from the server", async () => {
      const invalid = { field: "tags", as: "yaml" };
      answer({ sampled: 3, previews: [{ rule: invalid, status: "invalid", row: 0, error: 'unwrap "tags": unsupported unwrap kind "yaml" (want "key_values" or "json")' }] });
      renderPreview([invalid]);

      expect(await screen.findByRole("alert")).toHaveTextContent('unsupported unwrap kind "yaml"');
    });

    it("shows the server's refusal when the preview request fails", async () => {
      answer({ error: "connection refused" }, 400);
      renderPreview();

      expect(await screen.findByRole("alert")).toHaveTextContent("connection refused");
    });

    it("asks nothing while the draft has no rules", () => {
      renderPreview([]);
      expect(unwrapFetch).not.toHaveBeenCalled();
    });
  });

  describe("canonical conditions", () => {
    const converted = { search: { match: { all: [] } }, native: {}, layout: { fields: {} } };
    const stubTranslate = () => {
      const fetcher = vi.fn(async () => new Response(JSON.stringify(converted), { status: 200 }));
      vi.stubGlobal("fetch", fetcher);
      return fetcher;
    };

    it("explains canonical conditions in the source help and offers the action there", () => {
      render(
        <ProfileSourceCard draft={{ profile: "T", provider: { type: "opentelemetry" } }} indexFields={[]} sampleRows={[]} onChange={vi.fn()} />,
      );
      expect(screen.getByText(/Conditions written against canonical fields/)).toBeInTheDocument();
      expect(screen.getByText(/each connection resolves them to its own index fields and units/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Use canonical conditions" })).toBeInTheDocument();
    });

    it("switches the profile to canonical conditions through the same draft change the old button made", async () => {
      const fetcher = stubTranslate();
      const draft = {
        profile: "T",
        query: '{"query":{"match_all":{}}}',
        provider: { type: "opentelemetry", options: { index: "spans-*", search: { stale: true } } },
      };
      const onChange = vi.fn();
      render(<ProfileSourceCard draft={draft} indexFields={[]} sampleRows={[]} onChange={onChange} />);

      fireEvent.click(screen.getByRole("button", { name: "Use canonical conditions" }));

      await waitFor(() =>
        expect(onChange).toHaveBeenCalledWith({
          ...draft,
          query: "",
          search: converted.search,
          provider: { type: "opentelemetry", options: { index: "spans-*" } },
        }),
      );
      const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toMatch(/profile\/sample\/query$/);
      expect(JSON.parse(String(init.body))).toMatchObject({ direction: "canonical", query: { query: { match_all: {} } } });
    });

    it("shows the failure beside the action when the conversion is refused", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => new Response("layout unavailable", { status: 500 })));
      render(
        <ProfileSourceCard draft={{ profile: "T", provider: { type: "opensearch" } }} indexFields={[]} sampleRows={[]} onChange={vi.fn()} />,
      );
      fireEvent.click(screen.getByRole("button", { name: "Use canonical conditions" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("layout unavailable");
    });

    it("says canonical conditions are in use, with no action, once the profile has them", () => {
      render(
        <ProfileSourceCard
          draft={{ profile: "T", search: converted.search, provider: { type: "opentelemetry" } }}
          indexFields={[]} sampleRows={[]}
          onChange={vi.fn()}
        />,
      );
      expect(screen.getByText(/This profile uses canonical conditions/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Use canonical conditions" })).toBeNull();
    });

    it("has no canonical help for a provider without canonical conditions", () => {
      render(<ProfileSourceCard draft={{ profile: "L", provider: { type: "sql" } }} indexFields={[]} sampleRows={[]} onChange={vi.fn()} />);
      expect(screen.queryByText(/canonical/i)).toBeNull();
    });
  });
});

describe("ProfileQuerySection", () => {
  beforeAll(() => configureProfiles({ schema: testProfileSchema }));

  const renderQuery = (draft: Record<string, unknown>, extra: { sampleStale?: boolean; onChange?: () => void } = {}) =>
    render(
      <ProfileQuerySection
        draft={draft}
        discovered={[]}
        sampleStale={extra.sampleStale ?? false}
        onChange={extra.onChange ?? vi.fn()}
        onSample={vi.fn()}
      />,
    );

  it("holds the query workspace only: no Source card and no standalone canonical conditions section", () => {
    renderQuery({ profile: "T", provider: { type: "opentelemetry" } });

    expect(screen.queryByRole("heading", { name: "Source" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Connection" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Logical span conditions" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Use canonical conditions" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Query and provider options" })).toBeInTheDocument();
  });

  it("keeps the other provider options when the index is edited", () => {
    const options = { index: "logs-*", address: "" };
    const draft = { profile: "Logs", provider: { type: "opensearch", options } };
    const onChange = vi.fn();
    renderQuery(draft, { onChange });

    const pattern = "traces-*";
    fireEvent.change(screen.getByRole("textbox", { name: "Index" }), { target: { value: pattern } });
    expect(onChange).toHaveBeenLastCalledWith({ ...draft, provider: { ...draft.provider, options: { ...options, index: pattern } } });
  });

  it("leaves every option the Source card renders out of the query workspace's options form, even when the server's descriptor tags none", () => {
    const connection = "otel-stub";
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    client.setQueryData(["profile-wizard-descriptor", connection], {
      kind: "query",
      provider: "opentelemetry",
      language: "json",
      optionsSchema: {
        type: "object",
        properties: {
          format: { type: "string", title: "Document format" },
          dateField: { type: "string", title: "Date field" },
          traceIdField: { type: "string", title: "Trace ID field" },
          statusFields: { type: "array", title: "Status fields", items: { type: "string" } },
          unwrap: { type: "array", title: "Unwrap fields", items: { type: "string" } },
          selectFields: { type: "array", title: "Select fields", items: { type: "string" } },
        },
      },
    });
    const draft = { profile: "T", provider: { type: "opentelemetry", connection: `connection://${connection}` } };
    render(
      <QueryClientProvider client={client}>
        <ProfileQuerySection draft={draft} discovered={[]} sampleStale={false} onChange={vi.fn()} onSample={vi.fn()} />
      </QueryClientProvider>,
    );

    expect(screen.getByText("Select fields")).toBeInTheDocument();
    for (const title of ["Document format", "Date field", "Trace ID field", "Status fields", "Unwrap fields"]) {
      expect(screen.queryByText(title)).toBeNull();
    }
  });

  it("says when the sample is stale", () => {
    renderQuery({ profile: "T", provider: { type: "sql" } }, { sampleStale: true });
    expect(screen.getByText(/changed after the latest sample/)).toBeInTheDocument();
  });
});
