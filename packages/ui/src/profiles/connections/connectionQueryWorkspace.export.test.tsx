import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { BrowserDescriptor } from "./connectionBrowserModel";
import type { Inspection } from "./useInspection";
import { ConnectionQueryWorkspace } from "./connectionQueryWorkspace";

const descriptor: BrowserDescriptor = {
  kind: "query",
  provider: "opensearch",
  language: "json",
  allowEmptyQuery: true,
  optionsSchema: {
    type: "object",
    properties: {
      search: {
        type: "object",
        "x-clicky-component": "es-query-builder",
        "x-es-operators": [{ op: "term", label: "term", arity: "single", fieldTypes: ["keyword"] }],
      },
    },
  },
};
const inspection: Inspection = {
  nodes: [], databases: [], activeDatabase: "", sqlDatabase: "", targetKind: "index",
  loading: false, error: undefined, refreshing: false, refresh: vi.fn(),
};
const term = (value: string) => ({ query: { op: "term", field: "service.name", value } });

it("exports the search whose rows are shown, not the one being edited", async () => {
  const onExport = vi.fn().mockResolvedValue(undefined);
  const workspace = (service: string) => (
    <QueryClientProvider client={new QueryClient()}>
      <ConnectionQueryWorkspace
        id="export" title="Query" descriptor={descriptor} inspection={inspection} onDatabaseChange={() => {}}
        query="" onQueryChange={() => {}} options={{}} onOptionsChange={() => {}} onCatalogSelect={() => {}}
        search={term(service)} onSearchChange={() => {}} compileBaseUrl="/browser"
        execute={async () => ({ rows: [{ id: 1 }] })} onExport={onExport}
      />
    </QueryClientProvider>
  );
  const { rerender } = render(workspace("payments"));
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  fireEvent.click(await screen.findByRole("button", { name: "Open column menu" }));
  rerender(workspace("orders"));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Export…" }));
  fireEvent.click(screen.getByRole("button", { name: "Download" }));
  await waitFor(() => expect(onExport).toHaveBeenCalledOnce());
  expect(onExport.mock.calls[0]![0].options.search).toEqual(term("payments"));
});
