import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DataTableGroupByPicker } from "./DataTableGroupingControls";

const options = [
  { value: "status", label: "Status" },
  { value: "ledger", label: "Ledger" },
  { value: "year", label: "Year" },
];

const levels = () => screen.getAllByRole("listitem").map((item) => item.getAttribute("data-level"));

function Controlled({ initial, ...rest }: { initial: string[]; minLevels?: number; maxLevels?: number }) {
  const [value, setValue] = useState(initial);
  return <DataTableGroupByPicker options={options} value={value} onChange={setValue} {...rest} />;
}

describe("DataTableGroupByPicker", () => {
  it("lists the chosen levels in order, each named by its field", () => {
    render(<DataTableGroupByPicker options={options} value={["ledger", "status"]} onChange={vi.fn()} />);
    expect(levels()).toEqual(["ledger", "status"]);
    expect(screen.getByRole("group", { name: "Group by" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Move Ledger down" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Remove Status from grouping" })).toBeEnabled();
  });

  it("moves a level up and down with buttons named after the field, disabled at the ends", () => {
    const onChange = vi.fn();
    render(<DataTableGroupByPicker options={options} value={["status", "ledger", "year"]} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Move Status up" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Move Year down" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Move Ledger up" }));
    expect(onChange).toHaveBeenLastCalledWith(["ledger", "status", "year"]);
    fireEvent.click(screen.getByRole("button", { name: "Move Ledger down" }));
    expect(onChange).toHaveBeenLastCalledWith(["status", "year", "ledger"]);
  });

  it("removes a level and keeps the remaining order", () => {
    const onChange = vi.fn();
    render(<DataTableGroupByPicker options={options} value={["status", "ledger", "year"]} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove Ledger from grouping" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith(["status", "year"]);
  });

  it("adds a level at the end from a select that offers only the unused fields", () => {
    const onChange = vi.fn();
    render(<DataTableGroupByPicker options={options} value={["status"]} onChange={onChange} />);
    const add = screen.getByRole("combobox", { name: "Add group level" });
    expect(within(add).getAllByRole("option").map((option) => option.getAttribute("value"))).toEqual(["", "ledger", "year"]);
    fireEvent.change(add, { target: { value: "year" } });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(["status", "year"]);
  });

  it("hides the add control once every field is a level", () => {
    render(<DataTableGroupByPicker options={options} value={["status", "ledger", "year"]} onChange={vi.fn()} />);
    expect(screen.queryByRole("combobox", { name: "Add group level" })).toBeNull();
  });

  it("stops offering add at maxLevels and refuses removal below minLevels", () => {
    const { rerender } = render(<DataTableGroupByPicker options={options} value={["status"]} onChange={vi.fn()} maxLevels={1} minLevels={1} />);
    expect(screen.queryByRole("combobox", { name: "Add group level" })).toBeNull();
    expect(screen.getByRole("button", { name: "Remove Status from grouping" })).toBeDisabled();
    rerender(<DataTableGroupByPicker options={options} value={["status", "ledger"]} onChange={vi.fn()} minLevels={1} />);
    expect(screen.getByRole("button", { name: "Remove Status from grouping" })).toBeEnabled();
  });

  it("reflects the controlled value after the host applies each change", () => {
    render(<Controlled initial={["status", "ledger"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Move Ledger up" }));
    expect(levels()).toEqual(["ledger", "status"]);
    fireEvent.click(screen.getByRole("button", { name: "Remove Ledger from grouping" }));
    expect(levels()).toEqual(["status"]);
    fireEvent.change(screen.getByRole("combobox", { name: "Add group level" }), { target: { value: "year" } });
    expect(levels()).toEqual(["status", "year"]);
  });

  it("shows an empty hint when ungrouped", () => {
    render(<DataTableGroupByPicker options={options} value={[]} onChange={vi.fn()} />);
    expect(screen.getByText("Not grouped")).toBeInTheDocument();
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("refuses a level that is not an option, a duplicate level, and more levels than maxLevels", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<DataTableGroupByPicker options={options} value={["bogus"]} onChange={vi.fn()} />)).toThrow('"bogus"');
    expect(() => render(<DataTableGroupByPicker options={options} value={["status", "status"]} onChange={vi.fn()} />)).toThrow("more than once");
    expect(() => render(<DataTableGroupByPicker options={options} value={["status", "ledger"]} onChange={vi.fn()} maxLevels={1} />)).toThrow("maxLevels");
    consoleError.mockRestore();
  });
});
