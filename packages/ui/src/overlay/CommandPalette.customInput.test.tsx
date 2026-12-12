import { describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { CommandPalette, type CommandPaletteInputProps } from "./CommandPalette";
import { retainedActiveIndex, type CommandGroup, type CommandItem } from "./CommandPalette.model";

const rows: CommandItem[] = [
  { id: "alpha", label: "Alpha" },
  { id: "beta", label: "Beta" },
  { id: "gamma", label: "Gamma" },
];

function activeLabel(): string | null {
  const id = screen.getByRole("combobox").getAttribute("aria-activedescendant");
  return id ? (document.getElementById(id)?.textContent ?? null) : null;
}

function CustomField({ combobox, onTab }: { combobox: CommandPaletteInputProps; onTab: () => void }) {
  const { inputRef, onKeyDown, ...aria } = combobox;
  return (
    <input
      ref={inputRef}
      {...aria}
      aria-label="Custom search"
      onKeyDown={(event) => {
        if (event.key === "Tab") {
          event.preventDefault();
          onTab();
        }
        onKeyDown(event);
      }}
    />
  );
}

describe("CommandPalette customInput render function", () => {
  it("lets a custom field focus on open and drive the list with arrows and Enter", () => {
    const selected = vi.fn();
    render(
      <CommandPalette
        open
        hotkey={null}
        groups={[{ id: "g", items: rows.map((row) => ({ ...row, onSelect: () => selected(row.id) })) }]}
        customInput={(combobox) => <CustomField combobox={combobox} onTab={() => {}} />}
      />,
    );

    const field = screen.getByRole("combobox", { name: "Custom search" });
    expect(document.activeElement).toBe(field);
    expect(activeLabel()).toBe("Alpha");

    fireEvent.keyDown(field, { key: "ArrowDown" });
    fireEvent.keyDown(field, { key: "ArrowDown" });
    expect(activeLabel()).toBe("Gamma");

    fireEvent.keyDown(field, { key: "Enter" });
    expect(selected).toHaveBeenCalledWith("gamma");
  });

  it("leaves a key the custom field handled to the field", () => {
    const onTab = vi.fn();
    render(
      <CommandPalette
        open
        hotkey={null}
        groups={[{ id: "g", items: rows }]}
        customInput={(combobox) => <CustomField combobox={combobox} onTab={onTab} />}
      />,
    );

    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Tab" });
    expect(onTab).toHaveBeenCalledTimes(1);
  });
});

describe("CommandPalette highlight across result changes", () => {
  function Attachable() {
    const [used, setUsed] = useState<string[]>([]);
    const groups: CommandGroup[] = [{
      id: "g",
      items: rows.map((row) => ({ ...row, disabled: used.includes(row.id), onSelect: () => setUsed((u) => [...u, row.id]) })),
    }];
    return <CommandPalette open hotkey={null} closeOnSelect={false} groups={groups} />;
  }

  it("moves to the next selectable row when the highlighted one is disabled under the same query", () => {
    render(<Attachable />);
    const field = screen.getByRole("combobox");
    fireEvent.keyDown(field, { key: "ArrowDown" });
    expect(activeLabel()).toBe("Beta");

    fireEvent.keyDown(field, { key: "Enter" });
    expect(activeLabel()).toBe("Gamma");
  });
});

describe("retainedActiveIndex", () => {
  it.each([
    ["no previous row starts at the first selectable row", rows, undefined, 0],
    ["a row that is gone starts over", rows, "omega", 0],
    ["a row still present keeps the highlight", rows, "gamma", 2],
    ["a row that became disabled moves to the next selectable row", rows.map((r) => (r.id === "alpha" ? { ...r, disabled: true } : r)), "alpha", 1],
    ["every row disabled leaves nothing highlighted", rows.map((r) => ({ ...r, disabled: true })), "beta", -1],
  ] as const)("%s", (_name, items, previousId, expected) => {
    expect(retainedActiveIndex([...items], previousId)).toBe(expected);
  });
});
