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

    it("applies a preset chosen from the calendar menu", () => {
      const onChange = vi.fn();
      render(<DatePicker dateMath aria-label="Selected date" value="" onChange={onChange} />);

      fireEvent.click(screen.getByRole("button", { name: /open date picker/i }));
      fireEvent.click(screen.getByRole("button", { name: "now-30d" }));

      expect(onChange).toHaveBeenCalledWith("now-30d");
      expect(screen.queryByRole("group", { name: "Date math presets" })).toBeNull();
    });

    it("offers custom presets in place of the defaults", () => {
      render(
        <DatePicker
          dateMath
          dateMathPresets={["now-3d"]}
          aria-label="Selected date"
          value=""
          onChange={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: /open date picker/i }));
      const presets = within(screen.getByRole("group", { name: "Date math presets" }));

      expect(presets.getAllByRole("button").map((button) => button.textContent)).toEqual(["now-3d"]);
    });

    it("shows what the current expression resolves to and flags unparseable text", () => {
      const { rerender } = render(
        <DatePicker dateMath aria-label="Selected date" value="now-7d" onChange={vi.fn()} />,
      );

      fireEvent.click(screen.getByRole("button", { name: /open date picker/i }));
      expect(screen.getByTestId("date-math-resolved")).toBeTruthy();
      expect(screen.getByLabelText("Selected date").getAttribute("aria-invalid")).toBeNull();

      rerender(<DatePicker dateMath aria-label="Selected date" value="soonish" onChange={vi.fn()} />);

      expect(screen.getByLabelText("Selected date").getAttribute("aria-invalid")).toBe("true");
      expect(screen.getByText(/Not a date or date-math expression/)).toBeTruthy();
    });

    it("shows an inline calendar on the selected month, marks the value and picks a day", () => {
      const onChange = vi.fn();
      render(<DatePicker dateMath aria-label="Selected date" value="2026-04-21" onChange={onChange} />);

      fireEvent.click(screen.getByRole("button", { name: /open date picker/i }));

      expect(screen.getByText("April 2026")).toBeTruthy();
      expect(screen.getByRole("button", { name: "2026-04-21" }).getAttribute("aria-pressed")).toBe("true");
      expect(screen.queryByLabelText("Time")).toBeNull();
      expect(document.querySelector('input[type="date"]')).toBeNull();

      fireEvent.click(screen.getByRole("button", { name: "2026-04-02" }));

      expect(onChange).toHaveBeenCalledWith("2026-04-02");
      expect(screen.queryByRole("group", { name: "Date math presets" })).toBeNull();
    });

    it("pages between months and can pick a day from the next one", () => {
      const onChange = vi.fn();
      render(<DatePicker dateMath aria-label="Selected date" value="2026-04-21" onChange={onChange} />);

      fireEvent.click(screen.getByRole("button", { name: /open date picker/i }));
      fireEvent.click(screen.getByRole("button", { name: "Next month" }));

      expect(screen.getByText("May 2026")).toBeTruthy();

      fireEvent.click(screen.getByRole("button", { name: "2026-05-15" }));

      expect(onChange).toHaveBeenCalledWith("2026-05-15");
    });

    it("selects no calendar day while the value is a date-math expression", () => {
      render(<DatePicker dateMath aria-label="Selected date" value="now-7d" onChange={vi.fn()} />);

      fireEvent.click(screen.getByRole("button", { name: /open date picker/i }));

      expect(document.querySelector('[aria-pressed="true"][aria-label^="20"]')).toBeNull();
    });

    it("shows the resolved instant as ISO 8601", () => {
      render(<DatePicker dateMath aria-label="Selected date" value="now-7d" onChange={vi.fn()} />);

      fireEvent.click(screen.getByRole("button", { name: /open date picker/i }));

      expect(screen.getByTestId("date-math-resolved").textContent).toMatch(
        /^= \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
      );
    });
  });

  it("opens the same inline calendar without shortcuts when date math is off", () => {
    const onChange = vi.fn();
    render(<DatePicker aria-label="Selected date" value="2026-04-21" onChange={onChange} />);

    fireEvent.click(screen.getByRole("button", { name: /open date picker/i }));

    expect(screen.getByText("April 2026")).toBeTruthy();
    expect(screen.queryByRole("group", { name: "Date math presets" })).toBeNull();
    expect(screen.queryByTestId("date-math-resolved")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "2026-04-02" }));

    expect(onChange).toHaveBeenCalledWith("2026-04-02");
  });
});
