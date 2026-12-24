import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it } from "vitest";
import type { OperationsApiClient } from "./useOperations";
import { EntityExplorerApp } from "./EntityExplorerApp";
import { useMemoryRouter } from "./router";
import { RouterProvider } from "./RouterProvider";
import { ThemeProvider } from "../hooks/theme-provider";

const client: OperationsApiClient = {
  getOpenAPISpec: () => Promise.resolve({
    openapi: "3.0.0", info: { title: "test", version: "1" }, paths: {},
    "x-clicky": { surfaces: [{ key: "widgets", entity: "widget", title: "Widgets" }] },
  }),
  executeCommand: () => Promise.resolve({ success: true, exit_code: 0, contentType: "text/plain", stdout: "" }),
};
const pages = [{ key: "sources", label: "Sources", render: () => <p>the sources page</p> }];

function Harness({ path }: { path: string }) {
  return (
    <ThemeProvider defaultTheme="light">
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider adapter={useMemoryRouter(path)}>
          <EntityExplorerApp client={client} pages={pages} />
        </RouterProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

it.each(["/", "/sources", "/sources/db/traces", "/sources/100%"])("shows a host page at %s, whatever follows its key", async (path) => {
  render(<Harness path={path} />);
  expect(await screen.findByText("the sources page")).toBeInTheDocument();
});
