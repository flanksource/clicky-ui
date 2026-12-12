import { act, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RouterProvider } from "../rpc/RouterProvider";
import { useMemoryRouter } from "../rpc/router";
import { AppShell } from "./AppShell";

const navSections = [{ items: [{ key: "home", label: "Home", to: "/" }] }];

describe("AppShell sidebarFooter", () => {
  beforeEach(() => window.localStorage.clear());

  it("passes the collapsed flag to a function footer so it can render a compact form", () => {
    render(
      <AppShell
        navSections={navSections}
        sidebarFooter={(collapsed) => <span data-testid="footer">{collapsed ? "v" : "Version 1.2.3"}</span>}
      >
        <p>content</p>
      </AppShell>,
    );
    expect(screen.getByTestId("footer").textContent).toBe("Version 1.2.3");
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.getByTestId("footer").textContent).toBe("v");
  });

  it("hides a static footer while the rail is collapsed instead of overflowing the icon strip", () => {
    render(
      <AppShell navSections={navSections} sidebarFooter={<span data-testid="footer">Account switcher</span>}>
        <p>content</p>
      </AppShell>,
    );
    expect(screen.getByTestId("footer")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.queryByTestId("footer")).toBeNull();
    expect(document.querySelector('[data-slot="app-shell-sidebar-footer"]')).toBeNull();
  });

  it("centres a compact function footer in the collapsed rail", () => {
    render(
      <AppShell defaultCollapsed navSections={navSections} sidebarFooter={() => <span>v</span>}>
        <p>content</p>
      </AppShell>,
    );
    const footer = document.querySelector('[data-slot="app-shell-sidebar-footer"]');
    expect(footer?.className).toContain("justify-center");
  });

  it("renders a function footer expanded in the mobile drawer even when the rail is collapsed", () => {
    render(
      <AppShell defaultCollapsed navSections={navSections} sidebarFooter={(collapsed) => <span>{collapsed ? "short" : "long footer"}</span>}>
        <p>content</p>
      </AppShell>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Open Navigation" }));
    const drawer = screen.getByRole("dialog", { name: "Navigation" });
    expect(drawer.textContent).toContain("long footer");
  });
});

function Boom({ explode }: { explode: boolean }): ReactElement {
  if (explode) throw new Error("page crashed");
  return <p>page ok</p>;
}

describe("AppShell contentErrorBoundary", () => {
  beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));
  afterEach(() => vi.restoreAllMocks());

  function Host({ boundary, explodeOn }: { boundary: boolean; explodeOn: string }) {
    const adapter = useMemoryRouter("/crash");
    return (
      <RouterProvider adapter={adapter}>
        <AppShell
          brand={<span>Brand</span>}
          navSections={[
            {
              items: [
                { key: "crash", label: "Crash", to: "/crash" },
                { key: "safe", label: "Safe", to: "/safe" },
              ],
            },
          ]}
          {...(boundary ? { contentErrorBoundary: true } : {})}
        >
          <Boom explode={adapter.pathname === explodeOn} />
        </AppShell>
      </RouterProvider>
    );
  }

  it("keeps the nav usable when the page crashes and recovers when the route changes", () => {
    render(<Host boundary explodeOn="/crash" />);
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Safe" }).length).toBeGreaterThan(0);
    act(() => {
      fireEvent.click(screen.getAllByRole("link", { name: "Safe" })[0]!);
    });
    expect(screen.getByText("page ok")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders the inline fallback inside the main region, not as a second main landmark", () => {
    render(<Host boundary explodeOn="/crash" />);
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("alert").closest('[data-slot="app-shell-main"]')).toBeTruthy();
  });

  it("lets the error escape when the boundary is not requested", () => {
    expect(() => render(<Host boundary={false} explodeOn="/crash" />)).toThrow("page crashed");
  });
});
