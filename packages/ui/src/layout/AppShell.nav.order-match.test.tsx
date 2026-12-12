import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { RouterProvider } from "../rpc/RouterProvider";
import { useMemoryRouter } from "../rpc/router";
import { AppShell, type AppShellNavSection } from "./AppShell";

function Shell({ sections, path = "/" }: { sections: AppShellNavSection[]; path?: string }) {
  const adapter = useMemoryRouter(path);
  return (
    <RouterProvider adapter={adapter}>
      <AppShell brand={<span>Brand</span>} navSections={sections}>
        <p>content</p>
      </AppShell>
    </RouterProvider>
  );
}

const isActive = (name: string) => screen.getByRole("link", { name }).className.includes("text-sidebar-primary");

describe("AppShell nav item match", () => {
  beforeEach(() => window.localStorage.clear());

  it("highlights exactly one of /rates and /rates/preview with exact matching", () => {
    render(
      <Shell
        path="/rates/preview"
        sections={[
          {
            items: [
              { key: "rates", label: "Rates", to: "/rates", match: "exact" },
              { key: "preview", label: "Preview", to: "/rates/preview", match: "exact" },
            ],
          },
        ]}
      />,
    );
    expect({ rates: isActive("Rates"), preview: isActive("Preview") }).toEqual({ rates: false, preview: true });
  });

  it("highlights a section item for a parameterised route no `to` points at", () => {
    render(
      <Shell
        path="/template-editor/invoice"
        sections={[
          {
            items: [
              { key: "templates", label: "Templates", to: "/templates", match: ["/templates", "/template-editor/:name"] },
              { key: "rates", label: "Rates", to: "/rates", match: "prefix" },
            ],
          },
        ]}
      />,
    );
    expect({ templates: isActive("Templates"), rates: isActive("Rates") }).toEqual({ templates: true, rates: false });
  });

  it("applies match to items inside groups", () => {
    render(
      <Shell
        path="/ledgers/jms/entries"
        sections={[
          {
            groups: [
              {
                key: "ledgers",
                label: "Ledgers",
                forceExpanded: true,
                items: [{ key: "jms", label: "JMS", to: "/ledgers/jms", match: "prefix" }],
              },
            ],
          },
        ]}
      />,
    );
    expect(isActive("JMS")).toBe(true);
  });

  it("applies match in the tree variant too", () => {
    render(
      <Shell
        path="/rates/preview"
        sections={[
          {
            variant: "tree",
            items: [
              { key: "rates", label: "Rates", to: "/rates", match: "exact" },
              { key: "preview", label: "Preview", to: "/rates/preview", match: "exact" },
            ],
          },
        ]}
      />,
    );
    expect({ rates: isActive("Rates"), preview: isActive("Preview") }).toEqual({ rates: false, preview: true });
  });

  it("keeps an explicit `active` flag authoritative and leaves match-less items inactive", () => {
    render(
      <Shell
        path="/rates"
        sections={[
          {
            items: [
              { key: "rates", label: "Rates", to: "/rates" },
              { key: "forced", label: "Forced", to: "/forced", active: true, match: "exact" },
            ],
          },
        ]}
      />,
    );
    expect({ rates: isActive("Rates"), forced: isActive("Forced") }).toEqual({ rates: false, forced: true });
  });
});

describe("AppShell list-variant order", () => {
  beforeEach(() => window.localStorage.clear());

  const rowLabels = () =>
    [...document.querySelectorAll('[data-slot="app-shell-sidebar"] nav a, [data-slot="app-shell-sidebar"] nav button')].map(
      (el) => el.textContent?.trim(),
    );

  const section: AppShellNavSection = {
    items: [
      { key: "home", label: "Home", to: "/" },
      { key: "reports", label: "Reports", to: "/reports" },
    ],
    groups: [
      { key: "finance", label: "Financials", items: [{ key: "ledger", label: "Ledger", to: "/ledger" }] },
    ],
  };

  it("keeps items before groups without an order", () => {
    render(<Shell sections={[section]} />);
    expect(rowLabels()).toEqual(["Home", "Reports", "Financials", "Ledger"]);
  });

  it("interleaves groups and items per `order`, leaving unlisted children in default order after", () => {
    render(<Shell sections={[{ ...section, order: ["home", "finance"] }]} />);
    expect(rowLabels()).toEqual(["Home", "Financials", "Ledger", "Reports"]);
  });

  it("applies a group's own `order` to its children", () => {
    render(
      <Shell
        sections={[
          {
            groups: [
              {
                key: "outer",
                label: "Outer",
                forceExpanded: true,
                order: ["inner", "leaf"],
                items: [{ key: "leaf", label: "Leaf", to: "/leaf" }],
                groups: [{ key: "inner", label: "Inner", forceExpanded: true, items: [{ key: "deep", label: "Deep", to: "/deep" }] }],
              },
            ],
          },
        ]}
      />,
    );
    expect(rowLabels()).toEqual(["Outer", "Inner", "Deep", "Leaf"]);
  });

  it("throws on an order key that matches no child", () => {
    const failing = () => render(<Shell sections={[{ ...section, order: ["missing"] }]} />);
    const original = console.error;
    console.error = () => {};
    try {
      expect(failing).toThrow(/"missing" matches no item or group/);
    } finally {
      console.error = original;
    }
  });

  it("orders the flattened icon strip of a collapsed rail the same way", () => {
    window.localStorage.setItem("rail", "true");
    render(
      <RouterProvider adapter={{ pathname: "/", navigate: () => {}, renderLink: ({ to, title, children, className }) => <a href={to} title={title} className={className}>{children}</a> }}>
        <AppShell brand={<span>Brand</span>} collapsedStorageKey="rail" navSections={[{ ...section, order: ["finance", "home"] }]}>
          <p>content</p>
        </AppShell>
      </RouterProvider>,
    );
    const links = [...document.querySelectorAll('[data-slot="app-shell-sidebar"] nav a')].map((el) => el.getAttribute("href"));
    expect(links).toEqual(["/ledger", "/", "/reports"]);
  });
});
