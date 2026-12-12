import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { KeyValueField, type KeyValueEntry, type KeyValueFieldProps } from "./KeyValueField";

type Controlled = Omit<KeyValueFieldProps, "value" | "onChange"> & {
  initial: Record<string, string> | readonly KeyValueEntry[];
  onEmit: (next: unknown) => void;
};

function Controlled({ initial, onEmit, ...props }: Controlled) {
  const [value, setValue] = useState(initial);
  return (
    <KeyValueField
      {...props}
      value={value}
      onChange={(next) => {
        onEmit(next);
        setValue(next);
      }}
    />
  );
}

const keys = () => screen.getAllByRole("textbox", { name: "Key" }) as HTMLInputElement[];
const values = () => screen.getAllByRole("textbox", { name: "Value" }) as HTMLInputElement[];
const PARAMS = { region: "nz-north", tier: "gold" };

describe("KeyValueField", () => {
  it("renders one labelled key and value input per entry", () => {
    render(<Controlled initial={PARAMS} onEmit={vi.fn()} />);
    expect(keys().map((input) => input.value)).toEqual(["region", "tier"]);
    expect(values().map((input) => input.value)).toEqual(["nz-north", "gold"]);
  });

  it("keeps the same input mounted and focused while a key is renamed keystroke by keystroke", () => {
    const onEmit = vi.fn();
    render(<Controlled initial={PARAMS} onEmit={onEmit} />);
    const before = keys()[0]!;
    before.focus();
    for (const typed of ["regio", "region-", "region-a"]) {
      fireEvent.change(keys()[0]!, { target: { value: typed } });
    }
    expect(keys()[0]).toBe(before);
    expect(document.activeElement).toBe(before);
    expect(onEmit.mock.lastCall).toEqual([{ "region-a": "nz-north", tier: "gold" }]);
  });

  it("emits entries in row order when asked for ordered entries", () => {
    const onEmit = vi.fn();
    render(<Controlled initial={[{ key: "b", value: "2" }, { key: "a", value: "1" }]} output="entries" onEmit={onEmit} />);
    fireEvent.change(keys()[0]!, { target: { value: "c" } });
    expect(onEmit.mock.lastCall).toEqual([[{ key: "c", value: "2" }, { key: "a", value: "1" }]]);
  });

  it("emits the edited value for its key", () => {
    const onEmit = vi.fn();
    render(<Controlled initial={PARAMS} onEmit={onEmit} />);
    fireEvent.change(values()[1]!, { target: { value: "platinum" } });
    expect(onEmit.mock.lastCall).toEqual([{ region: "nz-north", tier: "platinum" }]);
  });

  it("shows a duplicate-key error on both rows and withholds the invalid value", () => {
    const onEmit = vi.fn();
    const onValidityChange = vi.fn();
    render(<Controlled initial={PARAMS} onEmit={onEmit} onValidityChange={onValidityChange} />);
    fireEvent.change(keys()[1]!, { target: { value: "region" } });
    expect(screen.getAllByText("Duplicate key")).toHaveLength(2);
    expect(keys().map((input) => input.getAttribute("aria-invalid"))).toEqual(["true", "true"]);
    expect(onEmit).not.toHaveBeenCalled();
    expect(onValidityChange.mock.lastCall).toEqual([false]);

    fireEvent.change(keys()[1]!, { target: { value: "tier" } });
    expect(screen.queryByText("Duplicate key")).toBeNull();
    expect(onEmit.mock.lastCall).toEqual([PARAMS]);
    expect(onValidityChange.mock.lastCall).toEqual([true]);
  });

  it("adds a blank row without emitting, then emits once it has a key", () => {
    const onEmit = vi.fn();
    render(<Controlled initial={PARAMS} onEmit={onEmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(keys()).toHaveLength(3);
    expect(onEmit).not.toHaveBeenCalled();
    fireEvent.change(keys()[2]!, { target: { value: "owner" } });
    fireEvent.change(values()[2]!, { target: { value: "ada" } });
    expect(onEmit.mock.lastCall).toEqual([{ ...PARAMS, owner: "ada" }]);
  });

  it("requires a key for a row that has a value", () => {
    const onEmit = vi.fn();
    render(<Controlled initial={{}} onEmit={onEmit} />);
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    fireEvent.change(values()[0]!, { target: { value: "orphan" } });
    expect(screen.getByText("Key is required")).toBeInTheDocument();
    expect(onEmit).not.toHaveBeenCalled();
  });

  it("removes a row and emits the rest", () => {
    const onEmit = vi.fn();
    render(<Controlled initial={PARAMS} onEmit={onEmit} />);
    fireEvent.click(screen.getAllByRole("button", { name: /^Remove/ })[0]!);
    expect(keys().map((input) => input.value)).toEqual(["tier"]);
    expect(onEmit.mock.lastCall).toEqual([{ tier: "gold" }]);
  });

  it("renders the custom value control and commits through it", () => {
    const onEmit = vi.fn();
    render(
      <Controlled
        initial={PARAMS}
        onEmit={onEmit}
        renderValue={({ value, onChange, "aria-label": label }) => (
          <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value)}>
            <option value="gold">gold</option>
            <option value="silver">silver</option>
            <option value="nz-north">nz-north</option>
          </select>
        )}
      />,
    );
    fireEvent.change(screen.getAllByRole("combobox", { name: "Value" })[1]!, { target: { value: "silver" } });
    expect(onEmit.mock.lastCall).toEqual([{ region: "nz-north", tier: "silver" }]);
  });

  it("reloads the rows when the parent supplies a different value", () => {
    const { rerender } = render(<KeyValueField value={PARAMS} onChange={vi.fn()} />);
    rerender(<KeyValueField value={{ owner: "ada" }} onChange={vi.fn()} />);
    expect(keys().map((input) => input.value)).toEqual(["owner"]);
  });

  it("is read only without add and remove controls", () => {
    render(<KeyValueField value={PARAMS} onChange={vi.fn()} readOnly />);
    expect(keys().every((input) => input.readOnly)).toBe(true);
    expect(screen.queryByRole("button", { name: "Add" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Remove/ })).toBeNull();
  });

  it("shows the empty message when there are no rows", () => {
    render(<KeyValueField value={{}} onChange={vi.fn()} emptyMessage="No parameters" />);
    expect(screen.getByText("No parameters")).toBeInTheDocument();
  });
});
