import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactElement, ReactNode } from "react";
import { expect, userEvent, within } from "storybook/test";
import { UiBox, UiGrid, UiHome } from "../icons";
import { RouterProvider } from "../rpc/RouterProvider";
import { useMemoryRouter } from "../rpc/router";
import { AppShell, type AppShellNavSection } from "./AppShell";

const meta: Meta<typeof AppShell> = {
  title: "Layout/AppShell/Navigation",
  component: AppShell,
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "Nav highlighting (`match`), interleaved ordering (`order`), a collapse-aware `sidebarFooter` and a content-level error boundary (`contentErrorBoundary`).",
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof AppShell>;

const Brand = <span className="font-bold tracking-tight">acme</span>;

function Frame({ path, children }: { path: string; children: (pathname: string) => ReactNode }) {
  const router = useMemoryRouter(path);
  return (
    <div className="h-[420px]">
      <RouterProvider adapter={router}>{children(router.pathname)}</RouterProvider>
    </div>
  );
}

const ratesSections: AppShellNavSection[] = [
  {
    label: "Pricing",
    items: [
      { key: "rates", label: "Rates", icon: UiGrid, to: "/rates", match: "exact" },
      { key: "preview", label: "Rate preview", icon: UiBox, to: "/rates/preview", match: "exact" },
      {
        key: "templates",
        label: "Templates",
        icon: UiHome,
        to: "/templates",
        match: ["/templates", "/template-editor/:name"],
      },
    ],
  },
];

export const MatchRoutes: Story = {
  name: "Nav item match",
  render: () => (
    <Frame path="/template-editor/invoice">
      {() => (
        <AppShell brand={Brand} navSections={ratesSections}>
          <p className="p-density-4 text-sm text-muted-foreground">
            The pathname is <code>/template-editor/invoice</code>: only Templates is highlighted, through its route
            pattern.
          </p>
        </AppShell>
      )}
    </Frame>
  ),
  play: async ({ canvasElement }) => {
    const sidebar = within(canvasElement.querySelector<HTMLElement>('[data-slot="app-shell-sidebar"]')!);
    await expect(sidebar.getByRole("link", { name: "Templates" }).className).toContain("text-sidebar-primary");
    await expect(sidebar.getByRole("link", { name: "Rates" }).className).not.toContain("text-sidebar-primary");
    await userEvent.click(sidebar.getByRole("link", { name: "Rate preview" }));
    await expect(sidebar.getByRole("link", { name: "Rate preview" }).className).toContain("text-sidebar-primary");
    await expect(sidebar.getByRole("link", { name: "Rates" }).className).not.toContain("text-sidebar-primary");
  },
};

export const InterleavedOrder: Story = {
  name: "List variant order",
  render: () => (
    <Frame path="/">
      {() => (
        <AppShell
          brand={Brand}
          navSections={[
            {
              label: "Finance",
              order: ["overview", "financials", "reports"],
              items: [
                { key: "overview", label: "Overview", to: "/overview" },
                { key: "reports", label: "Reports", to: "/reports" },
              ],
              groups: [
                {
                  key: "financials",
                  label: "Financials",
                  items: [
                    { key: "ledger", label: "Ledger", to: "/ledger" },
                    { key: "journals", label: "Journals", to: "/journals" },
                  ],
                },
              ],
            },
          ]}
        >
          <p className="p-density-4 text-sm text-muted-foreground">
            Financials sits between Overview and Reports instead of after every item.
          </p>
        </AppShell>
      )}
    </Frame>
  ),
};

export const CollapseAwareFooter: Story = {
  name: "Collapse-aware sidebarFooter",
  render: () => (
    <Frame path="/">
      {() => (
        <AppShell
          brand={Brand}
          navSections={[{ items: [{ key: "home", label: "Home", icon: UiHome, to: "/" }] }]}
          sidebarFooter={(collapsed) =>
            collapsed ? (
              <span title="Version 1.4.2" className="text-xs font-mono">
                v1
              </span>
            ) : (
              <span className="text-xs">Version 1.4.2 · acme-prod</span>
            )
          }
        >
          <p className="p-density-4 text-sm text-muted-foreground">Collapse the rail: the footer switches to its compact form.</p>
        </AppShell>
      )}
    </Frame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Version 1.4.2 · acme-prod")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Collapse sidebar" }));
    await expect(canvas.getByText("v1")).toBeInTheDocument();
  },
};

function Crashy({ pathname }: { pathname: string }): ReactElement {
  if (pathname === "/crash") throw new Error("The report page failed to render");
  return <p className="p-density-4 text-sm">The page rendered normally.</p>;
}

export const ContentErrorBoundary: Story = {
  name: "contentErrorBoundary",
  render: () => (
    <Frame path="/crash">
      {(pathname) => (
        <AppShell
          brand={Brand}
          contentErrorBoundary
          navSections={[
            {
              items: [
                { key: "crash", label: "Crashing page", to: "/crash", match: "exact" },
                { key: "safe", label: "Safe page", to: "/safe", match: "exact" },
              ],
            },
          ]}
        >
          <Crashy pathname={pathname} />
        </AppShell>
      )}
    </Frame>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toBeInTheDocument();
    await userEvent.click(canvas.getByRole("link", { name: "Safe page" }));
    await expect(canvas.getByText("The page rendered normally.")).toBeInTheDocument();
  },
};
