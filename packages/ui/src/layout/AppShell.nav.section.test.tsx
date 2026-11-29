import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AppShell, type AppShellNavSection } from "./AppShell";

const GROUP_KEY = "test:groups";

function sections(overrides: Partial<AppShellNavSection> = {}): AppShellNavSection[] {
  return [
    {
      label: "Other",
      items: [
        { key: "connection", label: "Connection", to: "/connection" },
        { key: "profiles", label: "Profiles", to: "/profiles" },
      ],
      ...overrides,
    },
    {
      label: "Schedule",
      items: [{ key: "run", label: "Run", to: "/run" }],
      ...overrides,
    },
  ];
}

function renderShell(navSections: AppShellNavSection[], collapsedRail = false) {
  return render(
    <AppShell
      brand={<span>Brand</span>}
      navSections={navSections}
      groupCollapsedStorageKey={GROUP_KEY}
      {...(collapsedRail ? { defaultCollapsed: true } : {})}
    >
      <p>content</p>
    </AppShell>,
  );
}

describe("AppShell collapsible nav sections", () => {
  beforeEach(() => window.localStorage.clear());

  it("renders a plain heading, not a toggle, for a section that is not collapsible", () => {
    renderShell(sections());
    expect(screen.queryByRole("button", { name: "Other" })).toBeNull();
    expect(screen.getByText("Other")).toBeTruthy();
  });

  it("hides only the clicked section's items, and restores them on a second click", () => {
    renderShell(sections({ collapsible: true }));
    const toggle = screen.getByRole("button", { name: "Other" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");

    fireEvent.click(toggle);
    expect(screen.queryByRole("link", { name: "Connection" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Profiles" })).toBeNull();
    expect(screen.getByRole("link", { name: "Run" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Other" }).getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(screen.getByRole("button", { name: "Other" }));
    expect(screen.getByRole("link", { name: "Connection" })).toBeTruthy();
  });

  it("keeps a forceExpanded section open although the user collapsed it earlier", () => {
    window.localStorage.setItem(GROUP_KEY, JSON.stringify({ "section:Other": true }));
    renderShell(sections({ collapsible: true }).map((section, index) =>
      index === 0 ? { ...section, forceExpanded: true } : section,
    ));
    expect(screen.getByRole("link", { name: "Connection" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Other" }).getAttribute("aria-expanded")).toBe("true");
  });

  it("starts collapsed when the section is defaultCollapsed", () => {
    renderShell(sections({ collapsible: true, defaultCollapsed: true }));
    expect(screen.queryByRole("link", { name: "Connection" })).toBeNull();
    expect(screen.getByRole("button", { name: "Other" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("persists a collapsed section under the group storage key and restores it on remount", () => {
    const first = renderShell(sections({ collapsible: true }));
    fireEvent.click(screen.getByRole("button", { name: "Other" }));
    expect(JSON.parse(window.localStorage.getItem(GROUP_KEY) ?? "{}")).toEqual({
      "section:Other": true,
    });
    first.unmount();

    renderShell(sections({ collapsible: true }));
    expect(screen.queryByRole("link", { name: "Connection" })).toBeNull();
    expect(screen.getByRole("link", { name: "Run" })).toBeTruthy();
  });

  it("keeps every item reachable in an icon-only rail, where there is no heading to toggle", () => {
    renderShell(sections({ collapsible: true, defaultCollapsed: true }), true);
    expect(screen.getByRole("link", { name: "Connection" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Run" })).toBeTruthy();
  });

  it("collapses a section's groups along with its items", () => {
    renderShell([
      {
        label: "Profiles",
        collapsible: true,
        items: [{ key: "root", label: "Root", to: "/root" }],
        groups: [
          {
            key: "jms",
            label: "jms",
            items: [{ key: "jms-all", label: "all", to: "/jms-all" }],
          },
        ],
      },
    ]);
    expect(screen.getByRole("link", { name: "all" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Profiles" }));
    expect(screen.queryByRole("link", { name: "all" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Root" })).toBeNull();
  });
});
