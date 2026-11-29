import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Timestamp } from "./Timestamp";

describe("Timestamp cell", () => {
  it("renders a string-encoded epoch as its instant, with the ISO form on hover", () => {
    const { container } = render(<Timestamp value="1776740399379" format="iso" />);

    expect(container.textContent).not.toBe("—");
    expect(container.querySelector("[title]")?.getAttribute("title")).toBe("2026-04-21T02:59:59.379Z");
  });

  it("renders an empty value as a dash", () => {
    const { container } = render(<Timestamp value={null} format="iso" />);

    expect(container.textContent).toBe("—");
  });

  // A dash says "no value"; a value that cannot be read as an instant is a
  // different fact, and hiding it behind the same dash is how a wrong-unit
  // column looked like missing data.
  it("shows an unreadable value verbatim and flags it, instead of a dash", () => {
    render(<Timestamp value={"9".repeat(30)} format="iso" />);

    const cell = screen.getByText("9".repeat(30));
    expect(cell.getAttribute("title")).toBe("Not a recognised timestamp");
    expect(cell.getAttribute("data-timestamp-invalid")).toBe("true");
  });
});
