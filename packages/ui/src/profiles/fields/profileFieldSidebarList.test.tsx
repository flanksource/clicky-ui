import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProfileFieldSidebarList } from "./profileFieldList";
import { useProfileFieldState } from "./profileFieldState";
import type { ProfileColumn } from "../wizard/profileWizardModel";

const discovered: ProfileColumn[] = [
  { name: "created_at", type: "datetime" },
  { name: "body", type: "string" },
];

function SidebarProbe({
  configured,
  onConfiguredChange = () => undefined,
}: {
  configured: ProfileColumn[];
  onConfiguredChange?: (columns: ProfileColumn[]) => void;
}) {
  const state = useProfileFieldState({
    discovered,
    configured,
    activeName: "created_at",
    onConfiguredChange,
    onActiveNameChange: () => undefined,
  });
  return <ProfileFieldSidebarList state={state} />;
}

describe("ProfileFieldSidebarList", () => {
  it("keeps its compact search and filters together on one row", () => {
    render(
      <SidebarProbe
        configured={[
          { name: "created_at", type: "datetime" },
          { name: "body", type: "string" },
        ]}
      />,
    );

    const search = screen.getByRole("searchbox", { name: "Search fields" });
    const filters = search.closest("[data-profile-field-filters]");

    expect(filters).toHaveAttribute("data-profile-field-filters", "compact");
    expect(filters).toContainElement(
      screen.getByRole("combobox", { name: "Filter by field type" }),
    );
    expect(filters).toContainElement(
      screen.getByRole("combobox", { name: "Filter by selection" }),
    );
    expect(search).toHaveClass("h-7");
  });

  it("leaves the field name on the row and moves type and actions into its menu", async () => {
    render(
      <SidebarProbe
        configured={[
          { name: "created_at", type: "datetime" },
          { name: "body", type: "string" },
        ]}
      />,
    );

    const name = screen.getByRole("button", { name: "created_at" });
    expect(name.querySelector("svg")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Hide created_at" }),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "More actions for created_at" }),
    );

    const menu = await screen.findByRole("menu", {
      name: "created_at field actions",
    });
    expect(within(menu).getByText("datetime type")).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: "Hide column" }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: "Disable filtering" }),
    ).toBeInTheDocument();
    expect(
      within(menu).getByRole("menuitem", { name: "Remove column" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
  });

  it("marks hidden fields, and marks a filter only on fields whose filtering is on", () => {
    render(
      <SidebarProbe
        configured={[
          { name: "created_at", type: "datetime" },
          { name: "traceID", type: "string", hidden: true },
          { name: "tags", type: "key_values", filter: { disabled: true } },
          { name: "process", type: "key_values" },
        ]}
      />,
    );
    const row = (name: string) => {
      const element = screen
        .getByRole("button", { name })
        .closest("[data-profile-column-row]");
      if (!(element instanceof HTMLElement)) {
        throw new Error(`Expected a row for ${name}`);
      }
      return element;
    };

    expect(row("created_at")).not.toHaveAttribute("data-field-hidden");
    expect(
      within(row("created_at")).queryByRole("img", { name: "Hidden column" }),
    ).not.toBeInTheDocument();
    expect(
      within(row("created_at")).getByRole("img", { name: "Filterable" }),
    ).toBeInTheDocument();

    expect(row("traceID")).toHaveAttribute("data-field-hidden", "true");
    expect(
      within(row("traceID")).getByRole("img", { name: "Hidden column" }),
    ).toBeInTheDocument();
    expect(
      within(row("traceID")).getByRole("img", { name: "Filterable" }),
    ).toBeInTheDocument();

    // Disabled outright, or a type no filter is offered for: no filter icon.
    for (const name of ["tags", "process"]) {
      expect(
        within(row(name)).queryByRole("img", { name: "Filterable" }),
      ).not.toBeInTheDocument();
      expect(
        within(row(name)).queryByRole("img", { name: "Filtering off" }),
      ).not.toBeInTheDocument();
    }
    expect(
      within(row("tags")).queryByRole("img", { name: "Hidden column" }),
    ).not.toBeInTheDocument();
  });

  it("writes visibility changes selected from the row menu", () => {
    const onConfiguredChange = vi.fn();
    render(
      <SidebarProbe
        configured={[{ name: "created_at", type: "datetime" }]}
        onConfiguredChange={onConfiguredChange}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", { name: "More actions for created_at" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Hide column" }));

    expect(onConfiguredChange).toHaveBeenLastCalledWith([
      { name: "created_at", type: "datetime", hidden: true },
    ]);
  });
});
