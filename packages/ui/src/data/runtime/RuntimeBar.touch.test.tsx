import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RuntimeBar } from "./RuntimeBar";

// jsdom matches no media query, so these pin the classes that size the controls.
describe("RuntimeBar coarse pointer targets", () => {
  it("gives the options menu a 44px target and lets the bar grow around it", () => {
    render(<RuntimeBar value={{ mode: "api" }} onChange={vi.fn()} />);
    const menu = screen.getByTitle("Runtime options");
    expect(menu.parentElement).toHaveClass(
      "pointer-coarse:h-11",
      "pointer-coarse:min-w-11",
    );
    const bar = screen.getByRole("group", { name: "Runtime" });
    expect(bar).toHaveClass("h-control-h", "pointer-coarse:h-auto");
  });

  it("measures the menu at the width it renders for overflow", () => {
    render(<RuntimeBar value={{ mode: "api" }} onChange={vi.fn()} />);
    const measured = document.querySelector("[data-runtime-bar-measure] > div");
    // The divider is outside the 44px target, as it is beside the real button.
    expect(measured?.lastElementChild).toHaveClass("border-l");
    expect(measured?.lastElementChild?.firstElementChild).toHaveClass(
      "pointer-coarse:min-w-11",
    );
  });
});
