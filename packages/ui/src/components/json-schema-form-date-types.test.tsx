import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { JsonSchemaForm } from "./JsonSchemaForm";
import type { JsonSchemaObject } from "./json-schema-form-types";

const windowSchema: JsonSchemaObject = {
  type: "object",
  properties: {
    since: { type: "string", title: "Sent since", format: "date-math" },
  },
};

function DateMathHarness({ initial, onChange }: { initial: string; onChange: (value: Record<string, unknown>) => void }) {
  const [value, setValue] = useState<Record<string, unknown>>({ since: initial });
  return (
    <JsonSchemaForm
      schema={windowSchema}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      showPreferencesMenu={false}
    />
  );
}

describe("JsonSchemaForm date-math", () => {
  it("offers date-math presets beside the calendar, and a preset sets the expression", () => {
    const onChange = vi.fn();
    render(<DateMathHarness initial="" onChange={onChange} />);

    const presets = screen.getByRole("group", { name: "Sent since presets" });
    expect(within(presets).getAllByRole("button").map((button) => button.textContent)).toEqual([
      "now-15m",
      "now-1h",
      "now-24h",
      "now-7d",
      "now-30d",
      "now",
    ]);
    fireEvent.click(within(presets).getByRole("button", { name: "now-24h" }));

    expect(onChange).toHaveBeenLastCalledWith({ since: "now-24h" });
    expect(screen.getByLabelText("Sent since")).toHaveValue("now-24h");
    expect(within(presets).getByRole("button", { name: "now-24h" })).toHaveAttribute("aria-pressed", "true");
  });

  it("keeps a typed expression as text and shows the instant it resolves to", () => {
    render(<DateMathHarness initial="" onChange={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Sent since"), { target: { value: "now-1h" } });

    expect(screen.getByLabelText("Sent since")).toHaveValue("now-1h");
    expect(screen.getByTestId("date-math-resolved").textContent).toMatch(/^= /);
  });

  it.each(["yesterday-ish", "now+999999999d", "now-999999999M", "now/y+999999999y"])("flags an invalid date-math value (%s)", (initial) => {
    render(<DateMathHarness initial={initial} onChange={vi.fn()} />);

    expect(screen.getByText("Not a date or date-math expression (e.g. now-24h)")).toBeTruthy();
  });
});

const schema: JsonSchemaObject = {
  type: "object",
  properties: {
    day: { type: "string", title: "Day", format: "date" },
    startedAt: { type: "string", title: "Started at", format: "date-time" },
  },
};

describe("JsonSchemaForm date types", () => {
  it("renders calendar dates separately from date and time values", () => {
    const { container } = render(
      <JsonSchemaForm
        schema={schema}
        value={{ day: "2026-07-01", startedAt: "2026-07-01T14:30:00+03:00" }}
        onChange={vi.fn()}
        showPreferencesMenu={false}
      />,
    );

    expect(screen.getByLabelText("Day")).toHaveAttribute("type", "date");
    expect(screen.getByLabelText("Started at")).toHaveAttribute("type", "text");
    expect(container.querySelectorAll('input[type="datetime-local"]')).toHaveLength(0);
  });
});
