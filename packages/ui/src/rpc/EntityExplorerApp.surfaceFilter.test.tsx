import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it } from "vitest";
import type { OpenAPISpec, ClickySurface } from "./types";
import type { OperationsApiClient } from "./useOperations";
import { EntityExplorerApp } from "./EntityExplorerApp";
import { useMemoryRouter } from "./router";
import { RouterProvider } from "./RouterProvider";
import { ThemeProvider } from "../hooks/theme-provider";

const surfaces: ClickySurface[] = [
  { key: "connection", entity: "connection", title: "Connection" },
  { key: "profile-logs", entity: "profile-logs", title: "Logs", parent: "profiles" },
  { key: "profile-traces", entity: "profile-traces", title: "Traces", parent: "profiles" },
];

function makeClient(): OperationsApiClient {
  const spec: OpenAPISpec = {
    openapi: "3.0.0",
    info: { title: "test", version: "1" },
    "x-clicky": { surfaces },
    paths: {},
  };
  return {
    getOpenAPISpec: () => Promise.resolve(spec),
    executeCommand: () =>
      Promise.resolve({ success: true, exit_code: 0, contentType: "text/plain", stdout: "" }),
  };
}

function Harness({
  path,
  surfaceFilter,
}: {
  path: string;
  surfaceFilter: (surface: ClickySurface) => boolean;
}) {
  const adapter = useMemoryRouter(path);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <ThemeProvider defaultTheme="light">
      <QueryClientProvider client={queryClient}>
        <RouterProvider adapter={adapter}>
          <EntityExplorerApp client={makeClient()} surfaceFilter={surfaceFilter} />
        </RouterProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

describe("EntityExplorerApp surfaceFilter", () => {
  beforeEach(() => window.localStorage.clear());

  it("lists only the surfaces the filter accepts in the navigation", async () => {
    render(<Harness path="/connection" surfaceFilter={(surface) => surface.key !== "profile-traces"} />);
    expect(await screen.findByRole("link", { name: "Logs" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Traces" })).toBeNull();
  });

  it("still resolves a deep link to a surface the filter hides", async () => {
    render(<Harness path="/profile-traces" surfaceFilter={(surface) => surface.key !== "profile-traces"} />);
    expect(await screen.findByRole("heading", { name: "Traces" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Traces" })).toBeNull();
  });

  it("lists a surface that others name as their parent at the head of their section", async () => {
    surfaces.push(
      { key: "run", entity: "run", title: "Run", parent: "schedule" },
      { key: "schedule", entity: "schedule", title: "Schedules" },
    );
    try {
      render(<Harness path="/connection" surfaceFilter={(surface) => surface.key !== "connection"} />);
      expect(await screen.findByRole("link", { name: "Schedules" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Other" })).toBeNull();
      const links = screen.getAllByRole("link").map((link) => link.textContent);
      expect(links.indexOf("Schedules")).toBe(links.indexOf("Run") - 1);
    } finally {
      surfaces.splice(-2);
    }
  });

  it("collapses a surface group from its heading and restores it", async () => {
    render(<Harness path="/connection" surfaceFilter={() => true} />);
    const toggle = await screen.findByRole("button", { name: "Profiles" });
    fireEvent.click(toggle);
    expect(screen.queryByRole("link", { name: "Logs" })).toBeNull();
    expect(screen.getByRole("link", { name: "Connection" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Profiles" }));
    expect(screen.getByRole("link", { name: "Logs" })).toBeTruthy();
  });
});
