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

  describe("dateMath", () => {
    it("applies a preset chosen from the calendar menu", () => {
      const onChange = vi.fn();
      render(<DateTimePicker dateMath aria-label="Selected time" value="" onChange={onChange} />);

      fireEvent.click(screen.getByRole("button", { name: /open time picker/i }));
      fireEvent.click(screen.getByRole("button", { name: "now-24h" }));

      expect(onChange).toHaveBeenCalledWith("now-24h");
      expect(screen.queryByRole("group", { name: "Date math presets" })).toBeNull();
    });

    it("shows what the current expression resolves to and flags unparseable text", () => {
      const { rerender } = render(
        <DateTimePicker dateMath aria-label="Selected time" value="now-1h" onChange={vi.fn()} />,
      );

      fireEvent.click(screen.getByRole("button", { name: /open time picker/i }));
      expect(screen.getByTestId("date-math-resolved")).toBeTruthy();
      expect(screen.getByLabelText("Selected time").getAttribute("aria-invalid")).toBeNull();

      rerender(<DateTimePicker dateMath aria-label="Selected time" value="soonish" onChange={vi.fn()} />);

      expect(screen.getByLabelText("Selected time").getAttribute("aria-invalid")).toBe("true");
    });

    it("offers an inline calendar and a time input and combines them into one value", () => {
      const onChange = vi.fn();
      render(
        <DateTimePicker dateMath aria-label="Selected time" value="2026-04-21T09:30" onChange={onChange} />,
      );

      fireEvent.click(screen.getByRole("button", { name: /open time picker/i }));
      const time = screen.getByLabelText("Time") as HTMLInputElement;

      expect(screen.getByRole("button", { name: "2026-04-21" }).getAttribute("aria-pressed")).toBe("true");
      expect(time.value).toBe("09:30");

      fireEvent.click(screen.getByRole("button", { name: "2026-04-02" }));
      expect(onChange).toHaveBeenLastCalledWith("2026-04-02T09:30");
      expect(screen.getByRole("group", { name: "Date math presets" })).toBeTruthy();

      fireEvent.change(time, { target: { value: "18:45" } });
      expect(onChange).toHaveBeenLastCalledWith("2026-04-21T18:45");
    });

    it("keeps only the date when the time is cleared", () => {
      const onChange = vi.fn();
      render(
        <DateTimePicker dateMath aria-label="Selected time" value="2026-04-21T09:30" onChange={onChange} />,
      );

      fireEvent.click(screen.getByRole("button", { name: /open time picker/i }));
      fireEvent.change(screen.getByLabelText("Time"), { target: { value: "" } });

      expect(onChange).toHaveBeenCalledWith("2026-04-21");
    });
  });

  it("opens the same inline calendar and time input without shortcuts when date math is off", () => {
    const onChange = vi.fn();
    render(<DateTimePicker aria-label="Selected time" value="2026-04-21T09:30" onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /open time picker/i }));

    expect(screen.getByText("April 2026")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Date math presets" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "2026-04-02" }));

    expect(onChange).toHaveBeenCalledWith("2026-04-02T09:30");
  });
});
