import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { PlaygroundSample } from "./api.ts";
import { SampleNavigator } from "./SampleNavigator.tsx";

const SAMPLES: PlaygroundSample[] = [
  { id: "2", label: "Row 2", input: "source:\n  Gender: F" },
  { id: "3", label: "Row 3", input: "source:\n  Gender: X" },
  { id: "4", label: "Row 4", input: "source: {}" },
];

function navigate(input: string, control: "Previous sample" | "Next sample") {
  const onSelect = vi.fn();
  render(<SampleNavigator samples={SAMPLES} input={input} onSelect={onSelect} />);
  fireEvent.click(screen.getByRole("button", { name: control }));
  return onSelect.mock.calls.map(([selected]) => selected);
}

describe("SampleNavigator", () => {
  it("selects the sample the input equals, numbered among all samples", () => {
    render(<SampleNavigator samples={SAMPLES} input={"source:\n  Gender: X\n"} onSelect={() => {}} />);
    const select = screen.getByRole("combobox", { name: "Sample" }) as HTMLSelectElement;
    expect({ value: select.value, text: select.selectedOptions[0]?.textContent }).toEqual({ value: "3", text: "Row 3 (2/3)" });
  });

  it.each([
    { name: "next from the middle loads the following sample", input: SAMPLES[1]!.input, control: "Next sample" as const, loaded: SAMPLES[2]!.input },
    { name: "next from the last wraps to the first", input: SAMPLES[2]!.input, control: "Next sample" as const, loaded: SAMPLES[0]!.input },
    { name: "previous from the first wraps to the last", input: SAMPLES[0]!.input, control: "Previous sample" as const, loaded: SAMPLES[2]!.input },
    { name: "next from an edited input starts at the first", input: "source: {Gender: M}", control: "Next sample" as const, loaded: SAMPLES[0]!.input },
    { name: "previous from an edited input starts at the last", input: "source: {Gender: M}", control: "Previous sample" as const, loaded: SAMPLES[2]!.input },
  ])("$name", ({ input, control, loaded }) => {
    expect(navigate(input, control)).toEqual([loaded]);
  });

  it("shows an edited input as Edited and loads a picked sample", () => {
    const onSelect = vi.fn();
    render(<SampleNavigator samples={SAMPLES} input="source: {Gender: M}" onSelect={onSelect} />);
    const select = screen.getByRole("combobox", { name: "Sample" }) as HTMLSelectElement;
    const shown = select.selectedOptions[0]?.textContent;
    fireEvent.change(select, { target: { value: "4" } });
    expect({ shown, loaded: onSelect.mock.calls }).toEqual({ shown: "Edited", loaded: [[SAMPLES[2]!.input]] });
  });
});
