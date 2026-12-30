import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FilterBar, type FilterBarLookupFilter } from "./FilterBar";

const OPTIONS = [
  { value: "team/platform", label: "Platform" },
  { value: "team/core", label: "Core" },
];
const UNLISTED = "team/not-yet-listed";

function renderLookup(overrides: Partial<FilterBarLookupFilter> = {}) {
  const onChange = vi.fn();
  render(
    <FilterBar
      autoSubmit={false}
      filters={[{ key: "team", kind: "lookup", label: "Team", value: "", options: OPTIONS, onChange, ...overrides }]}
    />,
  );
  const input = screen.getByLabelText("Team");
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: UNLISTED } });
  return { input, onChange };
}

describe("FilterBar lookup allowCustomValue", () => {
  it("commits a value that is not among the options when allowCustomValue is set", () => {
    const { input, onChange } = renderLookup({ allowCustomValue: true });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith(UNLISTED);
  });

  it("offers no custom entry and commits nothing for an unlisted value by default", () => {
    const { input, onChange } = renderLookup();
    expect(screen.queryByRole("option", { name: new RegExp(UNLISTED) })).toBeNull();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).not.toHaveBeenCalled();
  });

  it("commits an unlisted value when the operator leaves the field, not only on Enter", () => {
    const { onChange } = renderLookup({ allowCustomValue: true });
    fireEvent.mouseDown(document.body);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(UNLISTED);
  });

  it("offers no custom entry in the list for a single-value lookup, whatever its flag", () => {
    renderLookup({ allowCustomValue: true });
    expect(screen.queryByRole("option", { name: new RegExp(UNLISTED) })).toBeNull();
  });

  it.each([
    ["Platform", "the label as listed"],
    ["platform", "the label in lower case"],
    ["  PLATFORM ", "the label in upper case with spaces around it"],
  ])("commits the option's value, not the label, when %j (%s) is entered", (text) => {
    const { input, onChange } = renderLookup({ allowCustomValue: true });
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("team/platform");
  });

  it("commits the option's value for label text when the field is left", () => {
    const { input, onChange } = renderLookup({ allowCustomValue: true });
    fireEvent.change(input, { target: { value: "core" } });
    fireEvent.mouseDown(document.body);
    expect(onChange).toHaveBeenCalledExactlyOnceWith("team/core");
  });

  it("keeps text that is the exact value of an option, even when it is another option's label", () => {
    const { input, onChange } = renderLookup({
      allowCustomValue: true,
      options: [
        { value: "team/core", label: "Core" },
        { value: "core", label: "Backbone" },
      ],
    });
    fireEvent.change(input, { target: { value: "core" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("core");
  });

  it("commits the text as typed when it matches the label of more than one option", () => {
    const { input, onChange } = renderLookup({
      allowCustomValue: true,
      options: [
        { value: "a/platform", label: "Platform" },
        { value: "b/platform", label: "platform" },
      ],
    });
    fireEvent.change(input, { target: { value: "PLATFORM" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("PLATFORM");
  });

  it("selects the matching option, not the label text, unless allowCustomValue is set", () => {
    const { input, onChange } = renderLookup();
    fireEvent.change(input, { target: { value: "Platform" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith("team/platform");
  });

  it("clears the committed value with the clear button", () => {
    const onChange = vi.fn();
    render(
      <FilterBar
        autoSubmit={false}
        filters={[{ key: "team", kind: "lookup", label: "Team", value: UNLISTED, options: OPTIONS, onChange, allowCustomValue: true }]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("");
  });

  it("still commits a listed option when allowCustomValue is set", () => {
    const { input, onChange } = renderLookup({ allowCustomValue: true });
    fireEvent.change(input, { target: { value: "plat" } });
    fireEvent.mouseDown(screen.getByRole("option", { name: "Platform" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("team/platform");
  });
});
