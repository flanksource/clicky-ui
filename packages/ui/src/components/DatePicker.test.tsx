import { fireEvent, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { DatePicker } from "./DatePicker";

describe("DatePicker", () => {
  it("uses the density control height by default", () => {
    render(<DatePicker aria-label="Selected date" value="" onChange={vi.fn()} />);

    const input = screen.getByLabelText("Selected date");
    expect(input.className).toContain("h-control-h");
    expect(input.className).toContain("px-control-px");
    expect(input.className).toContain("text-sm");
  });

  it("lets inputClassName override the default height", () => {
    render(
      <DatePicker
        aria-label="Selected date"
        value=""
        onChange={vi.fn()}
        inputClassName="h-8"
      />,
    );

    const input = screen.getByLabelText("Selected date");
    expect(input.className).toContain("h-8");
    expect(input.className).not.toContain("h-control-h");
  });

  it("updates the selected value", () => {
    const onChange = vi.fn();

    render(<DatePicker aria-label="Selected date" value="" onChange={onChange} />);

    fireEvent.change(screen.getByLabelText("Selected date"), {
      target: { value: "2026-04-21" },
    });

    expect(onChange).toHaveBeenCalledWith("2026-04-21");
  });

  // The adornment slots `DateTimePicker` already offers: a consumer owns the
  // node, the picker only positions it — left of the calendar button, so the
  // two never sit on top of each other.
  it("renders a trailing adornment inside the control, clear of the calendar button", () => {
    render(
      <DatePicker
        aria-label="Selected date"
        value=""
        onChange={vi.fn()}
        suffix={<button type="button">Mark</button>}
      />,
    );

    const adornment = screen.getByRole("button", { name: "Mark" }).parentElement;
    expect(adornment?.className).toContain("right-7");
    expect(adornment?.closest("[data-jsf-control]")).not.toBeNull();
  });

  it("reserves room for a leading adornment so it cannot overlap the date", () => {
    render(
      <DatePicker
        aria-label="Selected date"
        value=""
        onChange={vi.fn()}
        prefix={<span>UTC</span>}
      />,
    );

    expect(screen.getByLabelText("Selected date").className).toContain("pl-8");
  });

  describe("dateMath", () => {
    afterEach(() => vi.useRealTimers());

    it("stays a native date input unless date math is opted into", () => {
      render(<DatePicker aria-label="Selected date" value="" onChange={vi.fn()} />);

      expect(screen.getByLabelText("Selected date").getAttribute("type")).toBe("date");
    });

    it("accepts typed date-math expressions in a text input", () => {
      const onChange = vi.fn();
      render(<DatePicker dateMath aria-label="Selected date" value="" onChange={onChange} />);

      const input = screen.getByLabelText("Selected date");
      expect(input.getAttribute("type")).toBe("text");
      fireEvent.change(input, { target: { value: "now-7d" } });

      expect(onChange).toHaveBeenCalledWith("now-7d");
    });

    it.each([
      { preset: "2026-04-01", selectable: false },
      { preset: "2026-04-10", selectable: true },
      { preset: "2026-04-30", selectable: true },
      { preset: "2026-05-01", selectable: false },
      { preset: "now-1d", selectable: false },
      { preset: "now+20d", selectable: true },
      { preset: "now+21d", selectable: false },
      { preset: "now+999999999d", selectable: false },
    ])("allows selection of $preset only when it resolves within the calendar bounds", ({ preset, selectable }) => {
      vi.setSystemTime(new Date("2026-04-10T12:00:00Z"));
      const onChange = vi.fn();

      render(
        <DatePicker dateMath dateMathPresets={[preset]} value="2026-04-21" min="2026-04-10" max="2026-04-30" onChange={onChange} />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Open date picker" }));
      const shortcuts = within(screen.getByRole("group", { name: "Date math presets" }));
      const shortcut = shortcuts.getByRole("button", { name: preset, exact: true });
      fireEvent.click(shortcut);

      expect(onChange.mock.calls).toEqual(selectable ? [[preset]] : []);
      expect(shortcut).toHaveProperty("disabled", !selectable);
    });

    it("checks a relative shortcut again if its date changes while the menu is open", () => {
      vi.setSystemTime(new Date("2026-04-30T23:59:00Z"));
      const onChange = vi.fn();
      render(<DatePicker dateMath dateMathPresets={["now"]} max="2026-04-30" onChange={onChange} />);

      fireEvent.click(screen.getByRole("button", { name: "Open date picker" }));
      const shortcut = screen.getByRole("button", { name: "now", exact: true });
      expect(shortcut).toBeEnabled();

      vi.setSystemTime(new Date("2026-05-01T00:00:00Z"));
      fireEvent.click(shortcut);

      expect(onChange).not.toHaveBeenCalled();
    });
  });
});
