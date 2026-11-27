import { fireEvent, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { TimeRange, type TimeRangeProps } from "./TimeRange";

describe("TimeRange", () => {
  it("renders an icon-only trigger that names the current range when compact", () => {
    render(<TimeRange compact from="now-25h" to="now" onApply={vi.fn()} />);

    const trigger = screen.getByRole("button", { name: /^time range filter: .*now-25h/i });
    expect(trigger).toHaveTextContent("");
    expect(trigger).toHaveAttribute("title", expect.stringMatching(/now-25h/));
    expect(trigger).toHaveClass("w-8");

    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Time range" })).toBeInTheDocument();
  });

  it("labels an unset time range as unbounded rather than as a window it does not apply", () => {
    render(<TimeRange from="" to="" onApply={vi.fn()} />);

    const trigger = screen.getByRole("button", { name: /time range filter/i });
    expect(trigger).toHaveTextContent("Any time");
    expect(trigger).not.toHaveTextContent("now-24h");
  });

  it("applies typed time range values from the custom inputs", () => {
    const onApply = vi.fn();

    render(<TimeRange from="now-24h" to="now" onApply={onApply} />);

    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
    fireEvent.change(screen.getByLabelText("Time range from"), {
      target: { value: "-2h" },
    });
    fireEvent.change(screen.getByLabelText("Time range to"), {
      target: { value: "now" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(onApply).toHaveBeenCalledWith("now-2h", "now");
  });

  it("renders chip rows grouped by unit and applies a chip selection", () => {
    const onApply = vi.fn();

    render(<TimeRange from="now-1d" to="now" onApply={onApply} />);

    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
    const filterList = screen.getByRole("list", { name: /time filters/i });

    const tokens = ["now-15m", "now-1h", "now-1d", "now-1w", "now-1M", "now-1y"];
    for (const token of tokens) {
      expect(within(filterList).getByRole("button", { name: token })).toBeInTheDocument();
    }

    expect(within(filterList).getByRole("button", { name: "now-1d" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(within(filterList).getByRole("button", { name: "now-1M" }));
    expect(onApply).toHaveBeenCalledWith("now-1M", "now");
  });

  it("falls back to the preset list when custom presets are provided for time", () => {
    const onApply = vi.fn();

    render(
      <TimeRange
        from=""
        to=""
        presets={[{ label: "Last hour", from: "now-1h", to: "now" }]}
        onApply={onApply}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
    const filterList = screen.getByRole("list", { name: /time filters/i });
    fireEvent.click(within(filterList).getByRole("button", { name: /last hour/i }));

    expect(onApply).toHaveBeenCalledWith("now-1h", "now");
  });

  it("clears a custom field via the inline close icon", () => {
    const onApply = vi.fn();

    render(<TimeRange from="now-24h" to="now" onApply={onApply} />);

    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
    fireEvent.change(screen.getByLabelText("Time range from"), {
      target: { value: "now-3h" },
    });

    fireEvent.click(screen.getByRole("button", { name: /clear time range from/i }));
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(onApply).toHaveBeenCalledWith("", "now");
  });

  it("renders chip rows for the date kind by default", () => {
    const onApply = vi.fn();

    render(<TimeRange kind="date" label="Date range" from="" to="" onApply={onApply} />);

    fireEvent.click(screen.getByRole("button", { name: /date range filter/i }));
    const filterList = screen.getByRole("list", { name: /time filters/i });

    expect(within(filterList).getByRole("button", { name: "now-1d" })).toBeInTheDocument();
    expect(within(filterList).getByRole("button", { name: "now-1w" })).toBeInTheDocument();
    expect(within(filterList).getByRole("button", { name: "now-1M" })).toBeInTheDocument();

    fireEvent.click(within(filterList).getByRole("button", { name: "now-7d" }));
    expect(onApply).toHaveBeenCalledWith("now-7d", "now");
  });

  it("opens a native date picker for the custom field when kind is date", () => {
    const onApply = vi.fn();

    render(<TimeRange kind="date" label="Date range" from="" to="" onApply={onApply} />);

    fireEvent.click(screen.getByRole("button", { name: /date range filter/i }));

    // The popover is portaled to the document body (floating-ui), so query the
    // hidden native date input from the document rather than the render container.
    const picker = document.querySelector('input[type="date"]') as HTMLInputElement & {
      showPicker?: () => void;
    };
    if (!picker) {
      throw new Error("Expected hidden date input for the custom field");
    }
    picker.showPicker = vi.fn();

    fireEvent.click(screen.getByRole("button", { name: /pick date range from/i }));
    expect(picker.showPicker).toHaveBeenCalledTimes(1);
  });

  it("keeps the custom time-of-day input opt-in when kind is time", () => {
    const onApply = vi.fn();

    render(<TimeRange from="now-24h" to="now" onApply={onApply} />);

    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));

    const datePicker = document.querySelector('input[type="date"]') as HTMLInputElement & {
      showPicker?: () => void;
    };
    expect(datePicker).not.toBeNull();
    expect(screen.queryByLabelText("Time range from time")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Time range timezone")).not.toBeInTheDocument();

    datePicker.showPicker = vi.fn();
    fireEvent.click(screen.getByRole("button", { name: /pick time range from/i }));
    expect(datePicker.showPicker).toHaveBeenCalledTimes(1);
  });

  it("composes a date and time selection into an offset datetime when time is enabled", () => {
    const onApply = vi.fn();

    render(
      <TimeRange
        from=""
        to="now"
        onApply={onApply}
        timeEnabled
        timeZone="UTC"
        timeZones={["UTC", "Asia/Jerusalem"]}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
    expect(screen.getByLabelText("Time range timezone")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Time range timezone"), {
      target: { value: "Asia/Jerusalem" },
    });
    fireEvent.change(screen.getByLabelText("Time range from"), {
      target: { value: "2026-05-01" },
    });
    fireEvent.change(screen.getByLabelText("Time range from time"), {
      target: { value: "09:30" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(onApply).toHaveBeenCalledWith("2026-05-01T09:30:00+03:00", "now");
  });

  it("renders configurable preset groups alongside this and last ranges", () => {
    const onApply = vi.fn();

    render(
      <TimeRange
        from=""
        to=""
        presets={["min", "hr", "day", "wk+", "this", "last"]}
        onApply={onApply}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
    const filterList = screen.getAllByRole("list", { name: /time filters/i })[0]!;

    expect(within(filterList).getByRole("button", { name: "now-15m" })).toBeInTheDocument();
    expect(within(filterList).getByRole("button", { name: "now-1h" })).toBeInTheDocument();
    expect(within(filterList).getByRole("button", { name: "now-1M" })).toBeInTheDocument();
    expect(screen.getByText("This")).toBeInTheDocument();
    expect(screen.getByText("Last")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "now/q" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /this year/i })).toHaveAttribute(
      "title",
      "this year",
    );
    fireEvent.click(screen.getByRole("button", { name: /this quarter/i }));

    expect(onApply).toHaveBeenCalledWith("now/q", "now/q+1q");
  });

  it("uses human labels for selected this/last ranges", () => {
    render(<TimeRange from="now/y" to="now/y+1y" presets={["this", "last"]} onApply={vi.fn()} />);

    expect(screen.getByRole("button", { name: /time range filter/i })).toHaveTextContent(
      "this year",
    );
  });

  it("keeps the popover open when a date is picked from the native picker", () => {
    const onApply = vi.fn();

    render(<TimeRange kind="date" label="Date range" from="" to="2026-05-05" onApply={onApply} />);

    fireEvent.click(screen.getByRole("button", { name: /date range filter/i }));
    expect(screen.getByRole("dialog", { name: /date range/i })).toBeInTheDocument();

    const picker = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(picker, { target: { value: "2026-04-15" } });

    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: /date range/i })).toBeInTheDocument();
    expect(screen.getByLabelText("Date range from")).toHaveValue("2026-04-15");

    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledWith("2026-04-15", "2026-05-05");
  });

  it("accepts a typed date value alongside date math in the custom field", () => {
    const onApply = vi.fn();

    render(<TimeRange kind="date" label="Date range" from="" to="" onApply={onApply} />);

    fireEvent.click(screen.getByRole("button", { name: /date range filter/i }));
    fireEvent.change(screen.getByLabelText("Date range from"), {
      target: { value: "2026-04-01" },
    });
    fireEvent.change(screen.getByLabelText("Date range to"), {
      target: { value: "now-1d" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(onApply).toHaveBeenCalledWith("2026-04-01", "now-1d");
  });

  it("applies date presets", () => {
    const onApply = vi.fn();

    render(
      <TimeRange
        kind="date"
        label="Date range"
        from=""
        to=""
        presets={[{ label: "Today", from: "2026-05-05", to: "2026-05-05" }]}
        onApply={onApply}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /date range filter/i }));
    fireEvent.click(screen.getByRole("button", { name: /today/i }));

    expect(onApply).toHaveBeenCalledWith("2026-05-05", "2026-05-05");
  });

  // Every case names its zone explicitly so none depends on the machine's zone. Europe/Berlin is
  // UTC+1 in winter (CET) and UTC+2 in summer (CEST); DST ends 2026-10-25 03:00 local (01:00Z).
  describe("absolute values in the selected time zone", () => {
    function openWith(from: string, timeZone = "Europe/Berlin") {
      const onApply = vi.fn();
      render(
        <TimeRange
          from={from}
          to="now"
          onApply={onApply}
          timeEnabled
          timeZone={timeZone}
          timeZones={["Europe/Berlin", "UTC", "Asia/Kolkata"]}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
      return onApply;
    }
    const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
    const apply = () => fireEvent.click(screen.getByRole("button", { name: "Apply" }));

    it("shows a Z instant as wall time in the selected zone, not as its UTC digits", () => {
      openWith("2026-10-27T12:00:00.000Z");
      expect(field("Time range from").value).toBe("2026-10-27");
      expect(field("Time range from time").value).toBe("13:00");
    });

    it("shows a numeric-offset instant as wall time in the selected zone", () => {
      openWith("2026-10-27T12:00:00+05:00");
      expect(field("Time range from time").value).toBe("08:00");
    });

    it("uses the summer offset for a summer instant", () => {
      openWith("2026-07-01T12:00:00Z");
      expect(field("Time range from time").value).toBe("14:00");
    });

    it("rolls the displayed date over when the zone is past midnight", () => {
      openWith("2026-10-27T23:30:00Z");
      expect(field("Time range from").value).toBe("2026-10-28");
      expect(field("Time range from time").value).toBe("00:30");
    });

    it("re-applies the original instant untouched, keeping its seconds and milliseconds", () => {
      const onApply = openWith("2026-10-27T12:00:30.500Z");
      apply();
      expect(onApply).toHaveBeenCalledWith("2026-10-27T12:00:30.500Z", "now");
    });

    it("sends the intended instant when the time is edited: 13:00 to 13:30 in Berlin is 12:30Z", () => {
      const onApply = openWith("2026-10-27T12:00:00.000Z");
      fireEvent.change(field("Time range from time"), { target: { value: "13:30" } });
      apply();
      expect(onApply).toHaveBeenCalledWith("2026-10-27T13:30:00+01:00", "now");
      expect(new Date(onApply.mock.calls[0]![0]).toISOString()).toBe("2026-10-27T12:30:00.000Z");
    });

    it("sends the intended instant when the date is edited", () => {
      const onApply = openWith("2026-10-27T12:00:00.000Z");
      fireEvent.change(field("Time range from"), { target: { value: "2026-07-01" } });
      apply();
      expect(onApply).toHaveBeenCalledWith("2026-07-01T13:00:00+02:00", "now");
    });

    it("re-displays the same instant when the zone selector changes, and still re-applies it untouched", () => {
      const onApply = openWith("2026-10-27T12:00:00.000Z");
      fireEvent.change(screen.getByLabelText("Time range timezone"), { target: { value: "Asia/Kolkata" } });
      expect(field("Time range from time").value).toBe("17:30");
      apply();
      expect(onApply).toHaveBeenCalledWith("2026-10-27T12:00:00.000Z", "now");
    });

    it("encodes local midnight with the correct offset", () => {
      const onApply = openWith("2026-10-27T12:00:00.000Z");
      fireEvent.change(field("Time range from time"), { target: { value: "00:00" } });
      apply();
      expect(onApply).toHaveBeenCalledWith("2026-10-27T00:00:00+01:00", "now");
    });

    it("encodes a wall time before the autumn DST change with the summer offset", () => {
      const onApply = openWith("2026-10-24T12:00:00.000Z");
      fireEvent.change(field("Time range from"), { target: { value: "2026-10-25" } });
      fireEvent.change(field("Time range from time"), { target: { value: "01:30" } });
      apply();
      expect(onApply).toHaveBeenCalledWith("2026-10-25T01:30:00+02:00", "now");
    });

    it("shows the trigger label as wall time in the selected zone, not the raw string", () => {
      render(
        <TimeRange
          from="2026-10-27T12:00:00.000Z"
          to="2026-10-27T14:30:00+00:00"
          onApply={vi.fn()}
          timeEnabled
          timeZone="Europe/Berlin"
        />,
      );
      expect(screen.getByRole("button", { name: /time range filter/i })).toHaveTextContent("2026-10-27 13:00 -> 2026-10-27 15:30");
    });

    it("shows an absolute start against now in the selected zone, and relative values as typed", () => {
      const { rerender } = render(<TimeRange from="2026-07-01T12:00:00Z" to="now" onApply={vi.fn()} timeEnabled timeZone="Asia/Kolkata" />);
      expect(screen.getByRole("button", { name: /time range filter/i })).toHaveTextContent("2026-07-01 17:30");
      rerender(<TimeRange from="now-90m" to="now" onApply={vi.fn()} timeEnabled timeZone="Asia/Kolkata" />);
      expect(screen.getByRole("button", { name: /time range filter/i })).toHaveTextContent("now-90m");
    });

    it("keeps the raw label when time fields (and so a zone) are not enabled", () => {
      render(<TimeRange from="2026-10-27T12:00:00.000Z" to="now" onApply={vi.fn()} />);
      expect(screen.getByRole("button", { name: /time range filter/i })).toHaveTextContent("2026-10-27T12:00:00.000Z");
    });

    it("leaves a typed wall time in the zone it was entered in", () => {
      const onApply = openWith("");
      fireEvent.change(field("Time range from"), { target: { value: "2026-10-27" } });
      fireEvent.change(field("Time range from time"), { target: { value: "09:15" } });
      apply();
      expect(onApply).toHaveBeenCalledWith("2026-10-27T09:15:00+01:00", "now");
    });
  });

  describe("a date picked without a time", () => {
    function pick(date: string, timeZone: string, props: Partial<TimeRangeProps> = {}) {
      const onApply = vi.fn();
      render(<TimeRange from="" to="now" onApply={onApply} timeEnabled timeZone={timeZone} timeZones={[timeZone, "UTC"]} {...props} />);
      const label = props.label ?? "Time range";
      fireEvent.click(screen.getByRole("button", { name: `${label} filter` }));
      fireEvent.change(screen.getByLabelText(`${label} from`), { target: { value: date } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      return onApply;
    }

    it.each([
      ["a winter day in Berlin", "2026-10-27", "Europe/Berlin", "+01:00"],
      ["the autumn DST change day in Berlin, whose midnight is still summer time", "2026-10-25", "Europe/Berlin", "+02:00"],
      ["the spring DST change day in Berlin, whose midnight is still winter time", "2026-03-29", "Europe/Berlin", "+01:00"],
      ["the spring DST change day in New York", "2026-03-08", "America/New_York", "-05:00"],
      ["the autumn DST change day in New York", "2026-11-01", "America/New_York", "-04:00"],
      ["a half-hour zone", "2026-10-27", "Asia/Kolkata", "+05:30"],
    ])("startOnly: the start means midnight in the selected zone on %s", (_name, date, zone, offset) => {
      expect(pick(date, zone, { startOnly: true })).toHaveBeenCalledWith(`${date}T00:00:00${offset}`, "now");
    });

    it.each([
      ["a winter day in Berlin", "2026-10-27", "Europe/Berlin"],
      ["the spring DST change day in New York", "2026-03-08", "America/New_York"],
    ])("without startOnly a bare start stays a bare date on %s", (_name, date, zone) => {
      expect(pick(date, zone)).toHaveBeenCalledWith(date, "now");
    });

    it("keeps a same-day range as two bare dates, so it still spans the whole day", () => {
      const onApply = vi.fn();
      render(<TimeRange from="" to="" onApply={onApply} timeEnabled timeZone="Europe/Berlin" />);
      fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
      fireEvent.change(screen.getByLabelText("Time range from"), { target: { value: "2026-10-27" } });
      fireEvent.change(screen.getByLabelText("Time range to"), { target: { value: "2026-10-27" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledExactlyOnceWith("2026-10-27", "2026-10-27");
    });

    it("keeps a bare end date bare so a server that rounds it up keeps the last day", () => {
      const onApply = vi.fn();
      render(<TimeRange from="now-7d" to="" onApply={onApply} timeEnabled timeZone="Europe/Berlin" />);
      fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
      fireEvent.change(screen.getByLabelText("Time range to"), { target: { value: "2026-10-27" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledExactlyOnceWith("now-7d", "2026-10-27");
    });

    it("keeps a bare-date preset highlighted and applies it untouched", () => {
      const onApply = vi.fn();
      render(
        <TimeRange
          from="2026-10-27"
          to="2026-10-27"
          onApply={onApply}
          timeEnabled
          timeZone="Europe/Berlin"
          chipRows={[{ id: "day", label: "Day", chips: [{ token: "2026-10-27", label: "27 Oct", to: "2026-10-27" }] }]}
        />,
      );
      fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
      const chip = screen.getByRole("button", { name: "2026-10-27" });
      expect(chip).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(chip);
      expect(onApply).toHaveBeenCalledExactlyOnceWith("2026-10-27", "2026-10-27");
    });

    it("means the same midnight when the date comes from the native calendar picker (startOnly)", () => {
      const onApply = vi.fn();
      render(<TimeRange startOnly from="" to="now" onApply={onApply} timeEnabled timeZone="Europe/Berlin" />);
      fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
      fireEvent.change(document.querySelector('input[type="date"]') as HTMLInputElement, { target: { value: "2026-10-27" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledWith("2026-10-27T00:00:00+01:00", "now");
      // The instant is the zone's midnight, not UTC midnight.
      expect(new Date(onApply.mock.calls[0]![0]).toISOString()).toBe("2026-10-26T23:00:00.000Z");
    });

    it("uses the zone chosen in the selector, not only the prop (startOnly)", () => {
      const onApply = vi.fn();
      render(<TimeRange startOnly from="" to="now" onApply={onApply} timeEnabled timeZone="UTC" timeZones={["UTC", "Asia/Kolkata"]} />);
      fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
      fireEvent.change(screen.getByLabelText("Time range timezone"), { target: { value: "Asia/Kolkata" } });
      fireEvent.change(screen.getByLabelText("Time range from"), { target: { value: "2026-10-27" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledWith("2026-10-27T00:00:00+05:30", "now");
    });

    it("keeps emitting a plain date for kind=date, even with a zone configured", () => {
      expect(pick("2026-10-27", "Europe/Berlin", { kind: "date", label: "Date range" })).toHaveBeenCalledWith("2026-10-27", "now");
    });

    it("keeps emitting a plain date for a time range without time fields, which has no zone to mean it in", () => {
      const onApply = vi.fn();
      render(<TimeRange from="" to="now" onApply={onApply} />);
      fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
      fireEvent.change(screen.getByLabelText("Time range from"), { target: { value: "2026-10-27" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledWith("2026-10-27", "now");
    });
  });

  describe("startOnly", () => {
    const open = () => fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));

    it("renders no end input and applies the typed start with an end of now", () => {
      const onApply = vi.fn();
      render(<TimeRange startOnly from="" to="" onApply={onApply} />);
      open();
      expect(screen.queryByLabelText("Time range to")).toBeNull();
      expect(screen.getByLabelText("Time range from")).toBeInTheDocument();
      fireEvent.change(screen.getByLabelText("Time range from"), { target: { value: "now-2h" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledExactlyOnceWith("now-2h", "now");
    });

    it("applies an unset start as an unset range", () => {
      const onApply = vi.fn();
      render(<TimeRange startOnly from="now-1h" to="now" onApply={onApply} />);
      open();
      fireEvent.change(screen.getByLabelText("Time range from"), { target: { value: "" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledExactlyOnceWith("", "");
    });

    it("ignores an end the host still passes, in the label and in what it applies", () => {
      const onApply = vi.fn();
      render(<TimeRange startOnly from="now-90m" to="2026-10-27T12:00:00Z" onApply={onApply} />);
      expect(screen.getByRole("button", { name: /time range filter/i })).toHaveTextContent(/^now-90m$/);
      open();
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledWith("now-90m", "now");
    });

    it("offers only chips and presets that end at now, and applies them with an end of now", () => {
      const onApply = vi.fn();
      render(
        <TimeRange
          startOnly
          from=""
          to=""
          onApply={onApply}
          presets={["min", "this", "last", { label: "Since midnight", from: "now/d", to: "now" }, { label: "Last week", from: "now/w-1w", to: "now/w" }]}
        />,
      );
      open();
      expect(screen.getByRole("button", { name: "now-15m" })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "this week" })).toBeNull();
      expect(screen.queryByRole("button", { name: "last week" })).toBeNull();
      expect(screen.queryByRole("button", { name: /Last week/ })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: /Since midnight/ }));
      expect(onApply).toHaveBeenCalledWith("now/d", "now");
    });

    it("applies a date and time as an offset instant in the selected zone", () => {
      const onApply = vi.fn();
      render(<TimeRange startOnly from="" to="" onApply={onApply} timeEnabled timeZone="Europe/Berlin" />);
      open();
      fireEvent.change(screen.getByLabelText("Time range from"), { target: { value: "2026-10-27" } });
      fireEvent.change(screen.getByLabelText("Time range from time"), { target: { value: "13:30" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledWith("2026-10-27T13:30:00+01:00", "now");
    });

    it("still renders both inputs by default", () => {
      render(<TimeRange from="" to="" onApply={vi.fn()} />);
      open();
      expect(screen.getByLabelText("Time range to")).toBeInTheDocument();
    });
  });

  // New York springs forward 2026-03-08: 02:00 EST (07:00Z) becomes 03:00 EDT, so wall times
  // 02:00-02:59 do not exist. Berlin springs forward 2026-03-29 and falls back 2026-10-25.
  describe("wall times around a DST change", () => {
    function encode(date: string, time: string, timeZone: string) {
      const onApply = vi.fn();
      render(<TimeRange from="" to="now" onApply={onApply} timeEnabled timeZone={timeZone} timeZones={[timeZone, "UTC"]} />);
      fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
      fireEvent.change(screen.getByLabelText("Time range from"), { target: { value: date } });
      fireEvent.change(screen.getByLabelText("Time range from time"), { target: { value: time } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      return onApply.mock.calls[0]![0] as string;
    }

    it.each([
      ["01:59", "-05:00", "2026-03-08T06:59:00.000Z"],
      ["03:00", "-04:00", "2026-03-08T07:00:00.000Z"],
      ["03:30", "-04:00", "2026-03-08T07:30:00.000Z"],
      ["04:00", "-04:00", "2026-03-08T08:00:00.000Z"],
      ["06:59", "-04:00", "2026-03-08T10:59:00.000Z"],
      ["07:00", "-04:00", "2026-03-08T11:00:00.000Z"],
    ])("New York %s on the spring-forward day is %s", (time, offset, instant) => {
      const sent = encode("2026-03-08", time, "America/New_York");
      expect(sent).toBe(`2026-03-08T${time}:00${offset}`);
      expect(new Date(sent).toISOString()).toBe(instant);
    });

    // Rule: a wall time that does not exist takes the offset from before the gap, so it lands after
    // the gap (the clock jumps forward), the same in every zone and what `new Date(...)` does.
    it.each([
      ["New York", "2026-03-08", "02:30", "America/New_York", "-05:00", "2026-03-08T07:30:00.000Z"],
      ["Berlin", "2026-03-29", "02:30", "Europe/Berlin", "+01:00", "2026-03-29T01:30:00.000Z"],
    ])("resolves a non-existent %s time forward, past the gap", (_zone, date, time, timeZone, offset, instant) => {
      const sent = encode(date, time, timeZone);
      expect(sent).toBe(`${date}T${time}:00${offset}`);
      expect(new Date(sent).toISOString()).toBe(instant);
    });

    // Rule: a wall time that occurs twice (the clock falls back) is its first occurrence, the same in every zone.
    it.each([
      ["New York", "2026-11-01", "01:30", "America/New_York", "-04:00", "2026-11-01T05:30:00.000Z"],
      ["Berlin", "2026-10-25", "02:30", "Europe/Berlin", "+02:00", "2026-10-25T00:30:00.000Z"],
    ])("resolves an ambiguous %s time to its first occurrence", (_zone, date, time, timeZone, offset, instant) => {
      const sent = encode(date, time, timeZone);
      expect(sent).toBe(`${date}T${time}:00${offset}`);
      expect(new Date(sent).toISOString()).toBe(instant);
    });
  });

  describe("an invalid time zone", () => {
    const message = (zone: string, source: string) => `TimeRange: ${source} ${JSON.stringify(zone)} is not a valid IANA time zone`;

    // React logs the error it rethrows from render.
    beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
    afterEach(() => vi.restoreAllMocks());

    it("fails the render naming the bad timeZone prop, even for a value with no offset", () => {
      expect(() => render(<TimeRange from="now-1h" to="now" onApply={vi.fn()} timeEnabled timeZone="Mars/Olympus" />)).toThrow(
        message("Mars/Olympus", "the timeZone prop"),
      );
    });

    it("fails the render naming a bad entry of timeZones", () => {
      expect(() =>
        render(<TimeRange from="" to="" onApply={vi.fn()} timeEnabled timeZone="UTC" timeZones={["UTC", "Not/AZone"]} />),
      ).toThrow(message("Not/AZone", "an entry of timeZones"));
    });

    it("does not touch the zone at all when time fields are off", () => {
      expect(() => render(<TimeRange from="now-1h" to="now" onApply={vi.fn()} timeZone="Mars/Olympus" />)).not.toThrow();
    });

    it("accepts every real zone it is given and sends a real offset, never a silent +00:00", () => {
      const onApply = vi.fn();
      render(<TimeRange from="" to="now" onApply={onApply} timeEnabled timeZone="Asia/Kolkata" />);
      fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
      fireEvent.change(screen.getByLabelText("Time range from"), { target: { value: "2026-10-27" } });
      fireEvent.change(screen.getByLabelText("Time range from time"), { target: { value: "10:00" } });
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      expect(onApply).toHaveBeenCalledWith("2026-10-27T10:00:00+05:30", "now");
    });
  });
});
