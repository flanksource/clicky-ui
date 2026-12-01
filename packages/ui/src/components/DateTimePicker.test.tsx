import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { DateTimePicker } from "./DateTimePicker";

describe("DateTimePicker", () => {
  it("uses the density control height by default", () => {
    render(<DateTimePicker aria-label="Selected time" value="" onChange={vi.fn()} />);

    const input = screen.getByLabelText("Selected time");
    expect(input.className).toContain("h-control-h");
    expect(input.className).toContain("px-control-px");
    expect(input.className).toContain("text-sm");
  });

  it("lets inputClassName override the default height", () => {
    render(
      <DateTimePicker
        aria-label="Selected time"
        value=""
        onChange={vi.fn()}
        inputClassName="h-8"
      />,
    );

    const input = screen.getByLabelText("Selected time");
    expect(input.className).toContain("h-8");
    expect(input.className).not.toContain("h-control-h");
  });

  it("updates the visible value", () => {
    const onChange = vi.fn();

    render(<DateTimePicker aria-label="Selected time" value="" onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("Selected time"), {
      target: { value: "now-6h" },
    });

    expect(onChange).toHaveBeenCalledWith("now-6h");
  });

  it("marks unparseable date math as invalid", () => {
    render(<DateTimePicker dateMath aria-label="Selected time" value="soonish" onChange={vi.fn()} />);

    expect(screen.getByLabelText("Selected time")).toHaveAttribute("aria-invalid", "true");
  });
});
