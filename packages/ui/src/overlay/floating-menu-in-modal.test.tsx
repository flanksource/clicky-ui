import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Combobox } from "../components/Combobox";
import { DropdownMenu } from "./DropdownMenu";

// A modal dialog such as Radix's sets `pointer-events: none` on the body, which
// menus rendered into the body inherit unless they set their own.
describe("menus opened from a modal dialog that disables the page", () => {
  beforeEach(() => {
    document.body.style.pointerEvents = "none";
  });
  afterEach(() => {
    document.body.style.pointerEvents = "";
  });

  it("keeps a combobox menu clickable", () => {
    render(
      <Combobox
        value=""
        onChange={vi.fn()}
        options={[{ value: "main", label: "main" }]}
      />,
    );
    fireEvent.focus(screen.getByRole("combobox"));
    expect(
      screen
        .getByRole("listbox")
        .closest<HTMLElement>("[style*='pointer-events']"),
    ).toHaveStyle({ pointerEvents: "auto" });
  });

  it("keeps a dropdown menu clickable", () => {
    render(
      <DropdownMenu
        label="Choices"
        items={[{ label: "JSON", onSelect: vi.fn() }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Choices" }));
    expect(screen.getByRole("menu")).toHaveClass("pointer-events-auto");
  });
});
