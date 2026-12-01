import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProfileColumn } from "../wizard/profileWizardModel";
import { ProfileEditorPreview } from "./profileEditorPreview";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const tags = [
  { key: "host.arch", type: "string", value: "amd64" },
  { key: "host.name", type: "string", value: "checkout-api-7d9" },
];

// What POST /profile/sample/mapping answers for the draft below: the clicky
// document the saved profile's own results page is served, so the preview and
// the saved view are one rendering.
const mappingDocument = {
  version: 1,
  node: {
    kind: "table",
    columns: [
      { name: "service", label: "Service" },
      { name: "tags", label: "Resource tags", type: "key_values" },
      { name: "started", label: "Started", kind: "timestamp" },
    ],
    rows: [
      {
        cells: {
          service: { kind: "text", text: "checkout-api", plain: "checkout-api" },
          tags: { kind: "text", text: JSON.stringify(tags), plain: JSON.stringify(tags) },
          started: {
            kind: "text",
            text: "2026-09-10 06:44:53",
            plain: "2026-09-10 06:44:53",
            filterValue: "2026-09-10T06:44:53.930Z",
          },
        },
      },
    ],
  },
};

const columns: ProfileColumn[] = [
  { name: "service", label: "Service" },
  { name: "tags", label: "Resource tags", type: "key_values" },
  { name: "started", label: "Started", type: "datetime" },
];
const sourceRows = [{ service: "checkout-api", tags, started: 1789022693930 }];
const sampleId = "sample-1";

function stubMapping() {
  const fetcher = vi.fn(async () =>
    new Response(
      JSON.stringify({
        normalizedRows: sourceRows,
        availableColumns: [],
        rows: sourceRows,
        resultColumns: [],
        document: mappingDocument,
      }),
      { status: 200 },
    ),
  );
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

it("renders a table profile's preview through the server-rendered clicky document, with tag pills and a formatted timestamp", async () => {
  const fetcher = stubMapping();
  render(
    <ProfileEditorPreview
      profile={{ profile: "otel", provider: { type: "opensearch" }, columns }}
      columns={columns}
      rows={sourceRows}
      sampleId={sampleId}
    />,
  );

  const pill = await screen.findByText("host.arch");
  const cell = pill.closest("td");
  if (!cell) throw new Error("Expected the tags cell");
  expect(within(cell).getByText("amd64")).toBeInTheDocument();
  expect(cell.textContent).not.toContain('{"key"');
  expect(screen.getByText("Resource tags")).toBeInTheDocument();

  const started = screen.getByText("checkout-api").closest("tr")?.querySelector("td:nth-child(3)");
  expect(started?.querySelector("[title]")?.getAttribute("title")).toBe("2026-09-10T06:44:53.930Z");
  expect(started?.textContent).not.toContain("1789022693930");

  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
  expect(url.endsWith("/profile/sample/mapping")).toBe(true);
  const body = JSON.parse(String(init.body));
  expect(body.sampleId).toBe(sampleId);
  expect(body).not.toHaveProperty("rows");
  expect(body.profile.columns).toEqual(columns);
});

it("does not feed a table profile's mapping response back as discovered span columns", async () => {
  stubMapping();
  const onNormalized = vi.fn();
  render(
    <ProfileEditorPreview
      profile={{ profile: "otel", provider: { type: "opensearch" }, columns }}
      columns={columns}
      rows={sourceRows}
      sampleId={sampleId}
      onNormalized={onNormalized}
    />,
  );
  await screen.findByText("host.arch");
  expect(onNormalized).not.toHaveBeenCalled();
});

it("asks for a sample instead of fetching when there are no rows", () => {
  const fetcher = stubMapping();
  render(<ProfileEditorPreview profile={{ profile: "otel", columns }} columns={columns} rows={[]} sampleId={undefined} />);
  expect(screen.getByText("Run a sample in Query to preview rows.")).toBeInTheDocument();
  expect(fetcher).not.toHaveBeenCalled();
});

it("says no columns are included when every column is hidden, without fetching", () => {
  const fetcher = stubMapping();
  const hidden = columns.map((column) => ({ ...column, hidden: true }));
  render(<ProfileEditorPreview profile={{ profile: "otel", columns: hidden }} columns={hidden} rows={sourceRows} sampleId={sampleId} />);
  expect(screen.getByText("No columns included yet.")).toBeInTheDocument();
  expect(fetcher).not.toHaveBeenCalled();
});

it("shows the stale-sample notice instead of a preview built from an out-of-date sample", () => {
  const fetcher = stubMapping();
  render(<ProfileEditorPreview profile={{ profile: "otel", columns }} columns={columns} rows={sourceRows} sampleId={sampleId} stale />);
  expect(screen.getByRole("status")).toHaveTextContent("Run a new sample to refresh the mapping preview.");
  expect(fetcher).not.toHaveBeenCalled();
});

it("surfaces a mapping failure rather than falling back to a raw table", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response("column x: invalid jsonpath", { status: 422 })));
  render(<ProfileEditorPreview profile={{ profile: "otel", columns }} columns={columns} rows={sourceRows} sampleId={sampleId} />);
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("column x: invalid jsonpath"));
});

describe("filters in the preview's filter bar", () => {
  const serviceFilterColumns = [
    { name: "service", label: "Service", filterKey: "service", filter: { kind: "text" } },
  ];
  const filteredRows = [{ service: "checkout-api", tags: [], started: 1789022693930 }];
  const filteredSampleId = "sample-filtered";

  function stubFilterRoutes(options: { sample?: () => Response } = {}) {
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/profile/sample"))
        return options.sample?.() ?? new Response(JSON.stringify({ sampleId: filteredSampleId, mappingInputRows: filteredRows, rows: [] }), { status: 200 });
      const body = JSON.parse(String(init?.body));
      const rows = body.sampleId === filteredSampleId ? filteredRows : sourceRows;
      return new Response(
        JSON.stringify({
          normalizedRows: rows,
          availableColumns: [],
          rows,
          resultColumns: serviceFilterColumns,
          document: mappingDocument,
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal("fetch", fetcher);
    return fetcher;
  }
  const callsTo = (fetcher: ReturnType<typeof stubFilterRoutes>, suffix: string) =>
    fetcher.mock.calls.filter(([input]) => String(input).endsWith(suffix)) as unknown as [string, RequestInit][];
  const lastMappedSample = (fetcher: ReturnType<typeof stubFilterRoutes>) => {
    const mappings = callsTo(fetcher, "/profile/sample/mapping");
    return JSON.parse(String(mappings[mappings.length - 1]![1].body)).sampleId;
  };
  const draft = { profile: "otel", provider: { type: "opensearch" }, columns };

  it("builds the filter controls from the result columns the service describes for the draft", async () => {
    stubFilterRoutes();
    const { container } = render(<ProfileEditorPreview profile={draft} columns={columns} rows={sourceRows} sampleId={sampleId} />);

    await screen.findByText("host.arch");
    const bar = container.querySelector('[data-slot="filter-bar"]');
    expect(bar?.textContent).toContain("Service");
  });

  it("applies a filter by re-sampling with it on the server, then maps that filtered sample through the draft, never filtering in the browser", async () => {
    const fetcher = stubFilterRoutes();
    const { container } = render(<ProfileEditorPreview profile={draft} columns={columns} rows={sourceRows} sampleId={sampleId} />);
    await screen.findByText("host.arch");

    const input = container.querySelector('[data-slot="filter-bar"] input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: "checkout-api" } });

    await waitFor(() => expect(callsTo(fetcher, "/profile/sample")).toHaveLength(1));
    const sample = JSON.parse(String(callsTo(fetcher, "/profile/sample")[0]![1].body));
    expect(sample).toMatchObject({
      filters: { service: "checkout-api" },
      filterColumns: columns,
      profile: { profile: "otel" },
    });
    expect(sample.profile).not.toHaveProperty("columns");
    await waitFor(() => expect(lastMappedSample(fetcher)).toBe(filteredSampleId));
  });

  it("returns to the unfiltered sample when the filter is cleared, without sampling again", async () => {
    const fetcher = stubFilterRoutes();
    const { container } = render(<ProfileEditorPreview profile={draft} columns={columns} rows={sourceRows} sampleId={sampleId} />);
    await screen.findByText("host.arch");
    const input = () => container.querySelector('[data-slot="filter-bar"] input') as HTMLInputElement;
    fireEvent.change(input(), { target: { value: "checkout-api" } });
    await waitFor(() => expect(callsTo(fetcher, "/profile/sample")).toHaveLength(1));

    await waitFor(() => expect(lastMappedSample(fetcher)).toBe(filteredSampleId));

    fireEvent.change(input(), { target: { value: "" } });

    await waitFor(() => expect(lastMappedSample(fetcher)).toBe(sampleId));
    expect(callsTo(fetcher, "/profile/sample")).toHaveLength(1);
  });

  it("surfaces a failed filtered sample and says the rows still shown are from before the filter, keeping the filter bar to change it", async () => {
    stubFilterRoutes({
      sample: () => new Response(JSON.stringify({ error: "opensearch rejected the filter" }), { status: 400 }),
    });
    const { container } = render(<ProfileEditorPreview profile={draft} columns={columns} rows={sourceRows} sampleId={sampleId} />);
    await screen.findByText("host.arch");

    fireEvent.change(container.querySelector('[data-slot="filter-bar"] input') as HTMLInputElement, {
      target: { value: "checkout-api" },
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("opensearch rejected the filter");
    expect(alert).toHaveTextContent("from before this filter");
    expect(container.querySelector('[data-slot="filter-bar"]')).not.toBeNull();
  });

  it("samples the filter again when the service no longer holds the filtered sample", async () => {
    // Each filtered sample gets a fresh id; the service has already dropped the first.
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).endsWith("/profile/sample"))
        return new Response(JSON.stringify({ sampleId: `${filteredSampleId}-${callsTo(fetcher, "/profile/sample").length}`, mappingInputRows: filteredRows, rows: [] }), { status: 200 });
      const body = JSON.parse(String(init?.body));
      if (body.sampleId === `${filteredSampleId}-1`)
        return new Response(JSON.stringify({ error: "the sample has expired", code: "sample_expired" }), { status: 410 });
      return new Response(JSON.stringify({ normalizedRows: [], availableColumns: [], rows: [], resultColumns: serviceFilterColumns, document: mappingDocument }), { status: 200 });
    });
    vi.stubGlobal("fetch", fetcher);
    const { container } = render(<ProfileEditorPreview profile={draft} columns={columns} rows={sourceRows} sampleId={sampleId} />);
    await screen.findByText("host.arch");

    fireEvent.change(container.querySelector('[data-slot="filter-bar"] input') as HTMLInputElement, {
      target: { value: "checkout-api" },
    });

    await waitFor(() => expect(callsTo(fetcher, "/profile/sample")).toHaveLength(2));
    await waitFor(() => expect(lastMappedSample(fetcher)).toBe(`${filteredSampleId}-2`));
  });
});
