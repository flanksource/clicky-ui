import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ClickyRow } from "../data/Clicky";
import type { ChatContextItem } from "../data/ai/context";
import {
  OperationEntityContextPicker,
  type OperationEntityContextPickerProps,
} from "./OperationEntityContextPicker";
import {
  contextItemFromEntityRow,
  entityContextItemID,
} from "./OperationEntityContextPicker.model";
import type { EntityContextCacheResource } from "./OperationEntityContextCache";
import { schemesClient } from "./operationEntityPicker.fixtures";
import type { ExecutionResponse, OpenAPISpec } from "./types";
import type { OperationsApiClient } from "./useOperations";

const text = (plain: string) => ({ kind: "text" as const, plain, text: plain });

const widgetRow: ClickyRow = {
  cells: {
    id: text("widget-1"),
    name: text("Quarterly close"),
    status: text("pending"),
    owner: text("Finance"),
  },
};

const secondWidgetRow: ClickyRow = {
  cells: {
    id: text("widget-2"),
    name: text("Year-end pack"),
    status: text("ready"),
    owner: text("Reporting"),
  },
};

function spec({ withDetail = true, withSearch = true } = {}): OpenAPISpec {
  return {
    openapi: "3.0.0",
    info: { title: "test", version: "1" },
    "x-clicky": {
      surfaces: [{ key: "widgets", entity: "widget", title: "Widgets" }],
    },
    paths: {
      "/api/v1/widgets": {
        get: {
          operationId: "widgets",
          parameters: [
            ...(withSearch
              ? [{ name: "q", in: "query" as const, "x-clicky": { role: "search" as const } }]
              : []),
            { name: "status", in: "query", "x-clicky": { role: "filter" } },
            { name: "limit", in: "query", "x-clicky": { role: "limit" } },
            { name: "offset", in: "query", "x-clicky": { role: "offset" } },
          ],
          "x-clicky": {
            surface: "widgets",
            verb: "list",
            scope: "collection",
            group: "Accounting Read",
          },
          responses: {},
        },
      },
      ...(withDetail
        ? {
            "/api/v1/widgets/{id}": {
              get: {
                operationId: "widget_get",
                parameters: [{ name: "id", in: "path" as const }],
                "x-clicky": {
                  surface: "widgets",
                  verb: "get" as const,
                  scope: "entity" as const,
                  idParam: "id",
                },
                responses: {},
              },
            },
          }
        : {}),
    },
  };
}

const tableResponse = (rows: ClickyRow[]): ExecutionResponse => ({
  success: true,
  exit_code: 0,
  contentType: "application/json+clicky",
  parsed: {
    version: 1,
    node: {
      kind: "table",
      columns: [
        { name: "id", label: "ID" },
        { name: "name", label: "Name" },
        { name: "status", label: "Status" },
        { name: "owner", label: "Owner" },
      ],
      rows,
    },
  },
});

const listResponse = tableResponse([widgetRow, secondWidgetRow]);

function multiGroupSpec(): OpenAPISpec {
  const listOp = (surface: string) => ({
    operationId: surface,
    "x-clicky": {
      surface,
      verb: "list" as const,
      scope: "collection" as const,
    },
    responses: {},
  });
  return {
    openapi: "3.0.0",
    info: { title: "test", version: "1" },
    "x-clicky": {
      surfaces: [
        {
          key: "accounts",
          entity: "account",
          title: "Accounts",
          parent: "xero",
        },
        { key: "offers", entity: "offer", title: "Offers", parent: "takealot" },
      ],
    },
    paths: {
      "/api/v1/accounts": { get: listOp("accounts") },
      "/api/v1/offers": { get: listOp("offers") },
    },
  };
}

function client(options: { withDetail?: boolean; withSearch?: boolean; rows?: ClickyRow[] } = {}) {
  const list = options.rows ? tableResponse(options.rows) : listResponse;
  const executeCommand = vi.fn(async (path: string) => {
    if (path.includes("{id}")) {
      return {
        success: true,
        exit_code: 0,
        parsed: {
          id: "widget-1",
          name: "Quarterly close",
          secret: "full detail",
        },
      } satisfies ExecutionResponse;
    }
    return list;
  });
  const value: OperationsApiClient = {
    getOpenAPISpec: async () => spec(options),
    executeCommand,
    lookupFilters: async () => ({ filters: { q: { label: "Search" } } }),
  };
  return { value, executeCommand };
}

function renderPicker(
  api: OperationsApiClient,
  props: Partial<OperationEntityContextPickerProps> = {},
) {
  const onAdd = props.onAdd ?? vi.fn();
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <OperationEntityContextPicker client={api} items={[]} onAdd={onAdd} {...props} />
    </QueryClientProvider>,
  );
  return onAdd;
}

async function openPalette() {
  fireEvent.click(screen.getByRole("button", { name: "Add context" }));
  return screen.findByRole("dialog", { name: "Add context" });
}

const searchInput = () => screen.getByRole("combobox", { name: "Search context" });
const typeQuery = (value: string) =>
  fireEvent.change(searchInput(), { target: { value } });
const chip = (name: string) => screen.getByRole("button", { name });
const option = (name: string | RegExp) => screen.findByRole("option", { name });

async function browseWidgetsTable() {
  await openPalette();
  fireEvent.click(await screen.findByRole("button", { name: "Widgets" }));
  fireEvent.click(await screen.findByRole("option", { name: /Browse Widgets table/ }));
}

async function openWidgetsTable() {
  await browseWidgetsTable();
  return screen.findByRole("dialog", { name: "Add Widgets context" });
}

beforeEach(() => vi.clearAllMocks());

describe("entity context conversion", () => {
  it("builds a stable compact context item around the rich record", () => {
    const item = contextItemFromEntityRow(
      { key: "widgets", entity: "widget", title: "Widgets" },
      widgetRow,
      { id: "widget-1", extra: true },
    );
    expect(item).toEqual({
      id: "entity:widgets:widget-1",
      type: "widgets",
      label: "Quarterly close",
      fields: { status: "pending", owner: "Finance" },
      payload: {
        surfaceKey: "widgets",
        surfaceTitle: "Widgets",
        entity: "widget",
        id: "widget-1",
        record: { id: "widget-1", extra: true },
      },
    });
  });
});

describe("OperationEntityContextPicker palette", () => {
  it("opens a search palette from the Add context button with the surface's rows", async () => {
    const api = client();
    renderPicker(api.value);

    const dialog = await openPalette();

    const quarterly = await option(/Quarterly close/);
    expect(quarterly).toHaveTextContent("pending · Finance");
    expect(within(dialog).getByRole("group", { name: "Widgets" })).toContainElement(quarterly);
    expect(chip("All")).toHaveAttribute("aria-pressed", "true");
    expect(api.executeCommand).toHaveBeenCalledWith(
      "/api/v1/widgets",
      "get",
      {},
      { Accept: "application/json+clicky" },
    );
    await waitFor(() => expect(searchInput()).toHaveFocus());
    expect(dialog).toHaveTextContent("↵ attach · ⇥ scope · esc close · 0 attached");
  });

  it("sends only the settled query to a list operation with a search parameter", async () => {
    const api = client();
    renderPicker(api.value);
    await openPalette();
    await option(/Quarterly close/);

    typeQuery("c");
    typeQuery("cl");
    typeQuery("close");

    await waitFor(() =>
      expect(api.executeCommand).toHaveBeenCalledWith(
        "/api/v1/widgets",
        "get",
        { q: "close" },
        { Accept: "application/json+clicky" },
      ),
    );
    const searched = api.executeCommand.mock.calls.filter(([, , params]) => "q" in (params ?? {}));
    expect(searched).toHaveLength(1);
  });

  it("fetches once and matches client-side when the list has no search parameter", async () => {
    const api = client({ withSearch: false });
    renderPicker(api.value);
    await openPalette();
    await option(/Quarterly close/);

    typeQuery("year");

    await waitFor(() =>
      expect(screen.queryByRole("option", { name: /Quarterly close/ })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("option", { name: /Year-end pack/ })).toBeInTheDocument();
    expect(api.executeCommand).toHaveBeenCalledTimes(1);

    typeQuery("finance");
    expect(await option(/Quarterly close/)).toBeInTheDocument();
    expect(api.executeCommand).toHaveBeenCalledTimes(1);
  });

  it("hydrates a clicked row through its detail operation and keeps the palette open", async () => {
    const api = client();
    const onAdd = renderPicker(api.value);
    await openPalette();

    fireEvent.click(await option(/Quarterly close/));

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(onAdd.mock.calls[0]?.[0].payload).toMatchObject({
      record: { secret: "full detail" },
    });
    expect(api.executeCommand).toHaveBeenCalledWith(
      "/api/v1/widgets/{id}",
      "get",
      { id: "widget-1" },
      { Accept: "application/json" },
    );
    expect(screen.getByRole("dialog", { name: "Add context" })).toBeInTheDocument();
  });

  it("falls back to the list row when the surface has no detail operation", async () => {
    const api = client({ withDetail: false });
    const onAdd = renderPicker(api.value);
    await openPalette();

    fireEvent.click(await option(/Quarterly close/));

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(onAdd.mock.calls[0]?.[0].payload).toMatchObject({
      record: { id: "widget-1", name: "Quarterly close", status: "pending", owner: "Finance" },
    });
  });

  it("attaches the highlighted row with Enter and moves the highlight with the arrow keys", async () => {
    const api = client({ withDetail: false });
    const onAdd = renderPicker(api.value);
    await openPalette();
    await option(/Quarterly close/);
    await waitFor(() => expect(searchInput()).toHaveFocus());

    fireEvent.keyDown(searchInput(), { key: "ArrowDown" });
    await waitFor(() =>
      expect(screen.getByRole("option", { name: /Year-end pack/ })).toHaveAttribute("aria-selected", "true"),
    );
    expect(searchInput()).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: /Year-end pack/ }).id,
    );
    fireEvent.keyDown(searchInput(), { key: "Enter" });

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(onAdd.mock.calls[0]?.[0].id).toBe("entity:widgets:widget-2");
  });

  it("disables an attached row with an Attached badge and counts it in the footer", async () => {
    const api = client();
    const onAdd = renderPicker(api.value, {
      items: [{ id: entityContextItemID("widgets", "widget-1"), type: "widgets", label: "Quarterly close" }],
    });
    const dialog = await openPalette();

    const attached = await option(/Quarterly close/);
    expect(attached).toHaveAttribute("aria-disabled", "true");
    expect(within(attached).getByText("Attached")).toBeInTheDocument();
    fireEvent.click(attached);

    expect(onAdd).not.toHaveBeenCalled();
    expect(dialog).toHaveTextContent("1 attached");
  });

  it("shows a hydration failure inline and keeps the palette open", async () => {
    const api = client();
    api.executeCommand.mockImplementation(async (path: string) => {
      if (path.includes("{id}")) throw new Error("detail unavailable");
      return listResponse;
    });
    const onAdd = renderPicker(api.value);
    await openPalette();

    fireEvent.click(await option(/Quarterly close/));

    expect(await screen.findByRole("alert")).toHaveTextContent("detail unavailable");
    expect(screen.getByRole("dialog", { name: "Add context" })).toBeInTheDocument();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("shows a list failure inline in the failing group", async () => {
    const api = client();
    api.executeCommand.mockRejectedValue(new Error("list exploded"));
    renderPicker(api.value);
    await openPalette();

    expect(await option("Widgets failed to load: list exploded")).toHaveAttribute("aria-disabled", "true");
  });

  it("shows an unsuccessful list command as an error rather than an empty group", async () => {
    const api = client();
    api.executeCommand.mockResolvedValue({ success: false, exit_code: 2, stderr: "denied" });
    renderPicker(api.value);
    await openPalette();

    expect(await option("Widgets failed to load: denied")).toBeInTheDocument();
  });
});

describe("OperationEntityContextPicker scope", () => {
  const manyRows = Array.from({ length: 10 }, (_, index) => ({
    cells: { id: text(`w-${index}`), name: text(`Widget ${index}`), status: text("ready") },
  }));

  it("caps each group at 8 rows under All and shows every row once a scope is chosen", async () => {
    const api = client({ rows: manyRows, withDetail: false });
    renderPicker(api.value);
    await openPalette();

    await option(/Widget 0/);
    expect(screen.getAllByRole("option")).toHaveLength(8);
    expect(screen.queryByRole("option", { name: /Browse Widgets table/ })).not.toBeInTheDocument();

    fireEvent.click(chip("Widgets"));

    await waitFor(() => expect(screen.getAllByRole("option")).toHaveLength(11));
    expect(chip("Widgets")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("option", { name: /Browse Widgets table/ })).toBeInTheDocument();
  });

  it("scopes on a typed surface key or label prefix and strips it from the query", async () => {
    const api = client();
    renderPicker(api.value);
    await openPalette();
    await option(/Quarterly close/);

    typeQuery("widgets:year");

    expect(chip("Widgets")).toHaveAttribute("aria-pressed", "true");
    expect(searchInput()).toHaveValue("year");

    fireEvent.click(chip("All"));
    typeQuery("wid:");
    expect(chip("Widgets")).toHaveAttribute("aria-pressed", "true");
    expect(searchInput()).toHaveValue("");
  });

  it("cycles the scope with Tab and Shift+Tab and returns to All on Backspace in an empty query", async () => {
    const api = client();
    const loadPulls = vi.fn(async () => []);
    renderPicker(api.value, {
      extraSources: [{ key: "prs", label: "Pull requests", load: loadPulls }],
    });
    await openPalette();
    await option(/Quarterly close/);

    fireEvent.keyDown(searchInput(), { key: "Tab" });
    expect(chip("Widgets")).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(searchInput(), { key: "Tab" });
    expect(chip("Pull requests")).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(searchInput(), { key: "Tab" });
    expect(chip("All")).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(searchInput(), { key: "Tab", shiftKey: true });
    expect(chip("Pull requests")).toHaveAttribute("aria-pressed", "true");

    typeQuery("x");
    fireEvent.keyDown(searchInput(), { key: "Backspace" });
    expect(chip("Pull requests")).toHaveAttribute("aria-pressed", "true");
    typeQuery("");
    fireEvent.keyDown(searchInput(), { key: "Backspace" });
    expect(chip("All")).toHaveAttribute("aria-pressed", "true");
  });

  it("builds the chips from the surface callbacks and orders them by group then title", async () => {
    const api: OperationsApiClient = {
      getOpenAPISpec: async () => multiGroupSpec(),
      executeCommand: vi.fn(async () => listResponse),
    };
    renderPicker(api, {
      surfaceFilter: (surface) => surface.key !== "hidden",
      surfaceLabel: (surface) => (surface.key === "accounts" ? "Xero Transactions" : "Takealot Offers"),
      surfaceGroup: (surface) => (surface.key === "accounts" ? "Xero" : "Takealot"),
    });
    const dialog = await openPalette();

    await screen.findByRole("button", { name: "Xero Transactions" });
    const chips = within(within(dialog).getByRole("group", { name: "Scope" })).getAllByRole("button");
    expect(chips.map((entry) => entry.textContent)).toEqual(["All", "Takealot Offers", "Xero Transactions"]);
    expect(chip("Xero Transactions")).toHaveAttribute("title", "Xero · Xero Transactions");
  });

  it("leaves out a surface the surfaceFilter rejects", async () => {
    const api = client();
    renderPicker(api.value, { surfaceFilter: () => false });
    await openPalette();

    expect(await screen.findByText("No matches")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Widgets" })).not.toBeInTheDocument();
  });
});

describe("OperationEntityContextPicker extra sources", () => {
  const pr: ChatContextItem = {
    id: "pr:acme/api#7",
    type: "pull-request",
    label: "Fix retries",
    fields: { repo: "acme/api", state: "open" },
    payload: { number: 7 },
  };

  it("queries each extra source with the settled query and attaches its item as-is", async () => {
    const api = client();
    const load = vi.fn(async (query: string) => (query === "retry" ? [pr] : []));
    const onAdd = renderPicker(api.value, {
      extraSources: [{ key: "prs", label: "Pull requests", load }],
    });
    await openPalette();
    await waitFor(() => expect(load).toHaveBeenCalledWith(""));

    typeQuery("retry");

    const row = await option(/Fix retries/);
    expect(load).toHaveBeenCalledWith("retry");
    expect(row).toHaveTextContent("acme/api · open");
    fireEvent.click(row);

    await waitFor(() => expect(onAdd).toHaveBeenCalledWith(pr));
    expect(api.executeCommand).not.toHaveBeenCalledWith(
      expect.stringContaining("{id}"),
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
  });

  it("scopes to an extra source by its label prefix and shows only that source", async () => {
    const api = client();
    const load = vi.fn(async () => [pr]);
    renderPicker(api.value, { extraSources: [{ key: "prs", label: "Pull requests", load }] });
    await openPalette();
    await option(/Quarterly close/);

    typeQuery("pull:");

    await waitFor(() =>
      expect(screen.queryByRole("option", { name: /Quarterly close/ })).not.toBeInTheDocument(),
    );
    expect(await option(/Fix retries/)).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Browse/ })).not.toBeInTheDocument();
  });

  it("disables an extra item that is already attached", async () => {
    const api = client();
    const onAdd = renderPicker(api.value, {
      items: [pr],
      extraSources: [{ key: "prs", label: "Pull requests", load: async () => [pr] }],
    });
    await openPalette();

    const row = await option(/Fix retries/);
    expect(within(row).getByText("Attached")).toBeInTheDocument();
    fireEvent.click(row);
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("shows an extra source failure inline without hiding the other sources", async () => {
    const api = client();
    renderPicker(api.value, {
      extraSources: [
        {
          key: "prs",
          label: "Pull requests",
          load: async () => {
            throw new Error("github 502");
          },
        },
      ],
    });
    await openPalette();

    expect(await option("Pull requests failed to load: github 502")).toBeInTheDocument();
    expect(await option(/Quarterly close/)).toBeInTheDocument();
  });
});

describe("OperationEntityContextPicker cache resources", () => {
  type WidgetRow = { slug: string; name: string; status: string };
  const cachedRows: WidgetRow[] = [
    { slug: "widget-1", name: "Quarterly close", status: "pending" },
    { slug: "widget-9", name: "Archived ledger", status: "done" },
  ];
  const widgets: EntityContextCacheResource<WidgetRow> = {
    base: "/api/cache-data",
    resource: "widgets",
    searchFields: ["name"],
    params: { updatedAt: "gte.recent" },
    widen: { label: "Search all widgets (slower)…", params: {} },
    id: (row) => row.slug,
    item: (row) => ({ label: row.name, fields: { status: row.status } }),
  };

  function stubCache(rows: (url: URL) => WidgetRow[]) {
    const fetch = vi.fn(async (input: string) => {
      const url = new URL(input, "http://localhost");
      const page = rows(url);
      return new Response(JSON.stringify(page), {
        headers: { "Content-Type": "application/json", "Content-Range": `0-${page.length - 1}/${page.length}` },
      });
    });
    vi.stubGlobal("fetch", fetch);
    return async (call: number) => {
      await waitFor(() => expect(fetch.mock.calls.length).toBeGreaterThan(call));
      return new URL(fetch.mock.calls[call]![0], "http://localhost");
    };
  }

  afterEach(() => vi.unstubAllGlobals());

  it("searches the cache resource server-side and attaches the cached row without the list or detail operation", async () => {
    const request = stubCache((url) => (url.searchParams.has("or") ? [cachedRows[0]!] : cachedRows));
    const api = client();
    const onAdd = renderPicker(api.value, { cacheResources: { widgets } });
    await openPalette();
    await option(/Archived ledger/);

    typeQuery("quarter");

    const searched = await request(1);
    await waitFor(() =>
      expect(screen.queryByRole("option", { name: /Archived ledger/ })).not.toBeInTheDocument(),
    );
    expect(searched.pathname).toBe("/api/cache-data/widgets");
    expect(Object.fromEntries(searched.searchParams)).toEqual({
      or: '(name.ilike."*quarter*")',
      updatedAt: "gte.recent",
      limit: "8",
    });
    fireEvent.click(await option(/Quarterly close/));

    expect(onAdd).toHaveBeenCalledWith({
      id: "entity:widgets:widget-1",
      type: "widgets",
      label: "Quarterly close",
      fields: { status: "pending" },
      payload: { surfaceKey: "widgets", surfaceTitle: "Widgets", entity: "widget", id: "widget-1", record: cachedRows[0] },
    });
    expect(api.executeCommand).not.toHaveBeenCalled();
  });

  it("offers a wider search once scoped, then drops the window filter and the offer", async () => {
    const request = stubCache((url) => (url.searchParams.has("updatedAt") ? [cachedRows[0]!] : cachedRows));
    renderPicker(client().value, { cacheResources: { widgets } });
    await openPalette();
    await option(/Quarterly close/);
    fireEvent.click(chip("Widgets"));

    fireEvent.click(await option("Search all widgets (slower)…"));

    expect(await option(/Archived ledger/)).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Search all widgets/ })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Browse Widgets table/ })).toBeInTheDocument();
    expect(Object.fromEntries((await request(2)).searchParams)).toEqual({ limit: "50" });
  });

  it("leaves out the browse row of a cache resource that cannot be browsed", async () => {
    stubCache(() => cachedRows);
    renderPicker(client().value, { cacheResources: { widgets: { ...widgets, browse: false } } });
    await openPalette();
    fireEvent.click(await screen.findByRole("button", { name: "Widgets" }));

    expect(await option(/Quarterly close/)).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Browse Widgets table/ })).not.toBeInTheDocument();
  });
});

describe("OperationEntityContextPicker browse table", () => {
  it("opens the picker dialog from the browse row and closes the palette", async () => {
    const api = client();
    renderPicker(api.value);

    const dialog = await openWidgetsTable();

    expect(dialog).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Add context" })).not.toBeInTheDocument();
  });

  it("hydrates the selected table row through its detail operation", async () => {
    const api = client();
    const onAdd = renderPicker(api.value);

    await openWidgetsTable();
    fireEvent.click(await screen.findByText("Quarterly close"));
    fireEvent.click(screen.getByRole("button", { name: "Add 1 record" }));

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(onAdd.mock.calls[0]?.[0].payload).toMatchObject({ record: { secret: "full detail" } });
  });

  it("disables a table row that is already attached", async () => {
    const api = client();
    const onAdd = renderPicker(api.value, {
      items: [{ id: entityContextItemID("widgets", "widget-1"), type: "widgets", label: "Quarterly close" }],
    });

    await openWidgetsTable();
    const rowLabel = await screen.findByText("Quarterly close");
    expect(screen.getByText("Attached")).toBeInTheDocument();
    fireEvent.click(rowLabel);

    expect(onAdd).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Add records" })).toBeDisabled();
    expect(
      screen.getByText("1 context record attached. Attached rows are disabled."),
    ).toBeInTheDocument();
  });

  it("keeps the dialog open and reports a detail hydration failure", async () => {
    const api = client();
    api.executeCommand.mockImplementation(async (path: string) => {
      if (path.includes("{id}")) throw new Error("detail unavailable");
      return listResponse;
    });
    const onAdd = renderPicker(api.value);

    await openWidgetsTable();
    fireEvent.click(await screen.findByText("Quarterly close"));
    fireEvent.click(screen.getByRole("button", { name: "Add 1 record" }));

    expect(await screen.findByText(/detail unavailable/)).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "Add Widgets context" })).toBeInTheDocument();
    expect(onAdd).not.toHaveBeenCalled();
  });

  it("selects multiple table rows and adds them in one batch", async () => {
    const api = client({ withDetail: false });
    const onAddMany = vi.fn();
    renderPicker(api.value, { onAddMany });

    await openWidgetsTable();
    fireEvent.click(await screen.findByText("Quarterly close"));
    fireEvent.click(screen.getByText("Year-end pack"));
    fireEvent.click(screen.getByRole("button", { name: "Add 2 records" }));

    await waitFor(() => expect(onAddMany).toHaveBeenCalledTimes(1));
    expect(onAddMany.mock.calls[0]?.[0].map((item: { id: string }) => item.id)).toEqual([
      "entity:widgets:widget-1",
      "entity:widgets:widget-2",
    ]);
  });

  it("keeps a selection made on a previous page after paging", async () => {
    const thirdWidgetRow: ClickyRow = {
      cells: { id: text("widget-3"), name: text("Q1 forecast"), status: text("ready"), owner: text("Finance") },
    };
    const fourthWidgetRow: ClickyRow = {
      cells: { id: text("widget-4"), name: text("Audit pack"), status: text("pending"), owner: text("Audit") },
    };
    // Server-shaped pages: the second page (offset >= 2) returns a disjoint set
    // of rows, and the response carries the total so a Next-page control appears.
    const pageResponse = (offset: number): ExecutionResponse => ({
      ...tableResponse(offset >= 2 ? [thirdWidgetRow, fourthWidgetRow] : [widgetRow, secondWidgetRow]),
      pagination: { total: 4, limit: 2, offset },
    });
    const executeCommand = vi.fn(
      async (_path: string, _method: string, params: Record<string, unknown>) =>
        pageResponse(Number(params?.offset ?? 0)),
    );
    const lookupFilters = vi.fn(async () => ({
      filters: {
        status: {
          label: "Status",
          options: { ready: text("Ready"), pending: text("Pending") },
        },
      },
    }));
    renderPicker({
      getOpenAPISpec: async () => spec({ withDetail: false }),
      executeCommand,
      lookupFilters,
    });

    await openWidgetsTable();
    expect(await screen.findByLabelText("Status")).toHaveRole("combobox");
    fireEvent.click(await screen.findByText("Quarterly close"));
    expect(await screen.findByRole("button", { name: "Add 1 record" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    fireEvent.click(await screen.findByText("Q1 forecast"));

    expect(await screen.findByRole("button", { name: "Add 2 records" })).toBeInTheDocument();
  });

  it("hands the surfaceRenderer the surface, the attached items and the default dialog", async () => {
    const api = client();
    const attached: ChatContextItem[] = [{ id: "x", type: "note", label: "Note" }];
    const surfaceRenderer = vi.fn(({ open, defaultView }) => (open ? defaultView : null));
    renderPicker(api.value, { items: attached, surfaceRenderer });
    await openPalette();
    await option(/Quarterly close/);
    expect(surfaceRenderer).not.toHaveBeenCalled();

    fireEvent.click(chip("Widgets"));
    fireEvent.click(await option(/Browse Widgets table/));

    expect(await screen.findByRole("dialog", { name: "Add Widgets context" })).toBeInTheDocument();
    const context = surfaceRenderer.mock.calls.at(-1)?.[0];
    expect(context).toMatchObject({
      surface: { key: "widgets" },
      listOperation: { path: "/api/v1/widgets" },
      detailOperation: { path: "/api/v1/widgets/{id}" },
      items: attached,
      open: true,
    });
  });

  it("lets the surfaceRenderer replace the dialog entirely", async () => {
    const api = client();
    renderPicker(api.value, {
      surfaceRenderer: ({ open, close }) =>
        open ? (
          <div role="dialog" aria-label="Widget map">
            <button type="button" onClick={close}>
              Done
            </button>
          </div>
        ) : null,
    });
    await browseWidgetsTable();

    expect(await screen.findByRole("dialog", { name: "Widget map" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Add Widgets context" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog", { name: "Widget map" })).not.toBeInTheDocument();
  });
});

describe("OperationEntityContextPicker with the picker fixtures", () => {
  it("lists the schemes surface and attaches a row through the shared fixture client", async () => {
    const onAdd = renderPicker(schemesClient());
    await openPalette();

    const row = await option(/G0000011/);
    expect(row).toHaveTextContent("Acme Mining · Active");
    fireEvent.click(row);

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(onAdd.mock.calls[0]?.[0]).toMatchObject({ id: "entity:schemes:G0000011", type: "schemes" });
  });
});
