import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it } from "vitest";
import type { OperationsApiClient } from "./useOperations";
import { EntityExplorerApp, type ExplorerPage } from "./EntityExplorerApp";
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

function Harness({ path, pageKey = "sources", before = [] }: { path: string; pageKey?: string; before?: ExplorerPage[] }) {
  const router = useMemoryRouter(path);
  return (
    <ThemeProvider defaultTheme="light">
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <RouterProvider adapter={router}>
          <output aria-label="path">{router.pathname}</output>
          <EntityExplorerApp client={client} pages={[...before, { key: pageKey, label: "Sources", render: () => <p>the sources page</p> }]} />
        </RouterProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

it.each(["/", "/sources", "/sources/db/traces", "/sources/100%"])("shows a host page at %s, whatever follows its key", async (path) => {
  render(<Harness path={path} />);
  expect(await screen.findByText("the sources page")).toBeInTheDocument();
});

it.each([
  ["tracés", "/tr%C3%A9s", false],
  ["tracés", "/trac%C3%A9s", true],
  ["tracés", "/tracés/db", true],
  ["100% of it", "/100%25%20of%20it/db", true],
])("matches the page key %s against %s as the browser reports it", async (pageKey, path, shown) => {
  render(<Harness path={path} pageKey={pageKey} />);
  await screen.findByText("Widgets");
  expect(screen.queryByText("the sources page") !== null).toBe(shown);
});

it("opens the page a link was made for, not an earlier one whose key reads like it", async () => {
  render(<Harness path="/a%20b" pageKey="a b" before={[{ key: "a%20b", label: "Other", render: () => <p>the other page</p> }]} />);
  expect(await screen.findByText("the sources page")).toBeInTheDocument();
  expect(screen.queryByText("the other page")).toBeNull();
});

it("lands on and links to the encoded key of a page", async () => {
  render(<Harness path="/" pageKey="tracés" />);
  expect(await screen.findByText("the sources page")).toBeInTheDocument();
  expect(screen.getByLabelText("path")).toHaveTextContent("/trac%C3%A9s");
  expect(screen.getByRole("link", { name: "Sources" })).toHaveAttribute("href", "/trac%C3%A9s");
});
