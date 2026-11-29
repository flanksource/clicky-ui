import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { JsonSchemaForm } from "./JsonSchemaForm";
import type { JsonSchemaObject } from "./json-schema-form-types";

const schema: JsonSchemaObject = {
  type: "object",
  properties: {
    name: { type: "string", title: "Name" },
    output: {
      type: "array",
      title: "Output",
      items: { type: "string", enum: ["table", "json"], "x-enum-descriptions": { table: "Aligned text", json: "JSON rows" } },
    },
    ignore: { type: "array", title: "Ignore", items: { type: "string" } },
  },
};

function Harness({ onValue }: { onValue: (value: Record<string, unknown>) => void }) {
  const [value, setValue] = useState<Record<string, unknown>>({});
  return (
    <JsonSchemaForm
      schema={schema}
      value={value}
      onChange={(next) => {
        onValue(next);
        setValue(next);
      }}
      layout={{ mode: "stacked", emptyArrays: "add-menu" }}
      applyDefaults={false}
      showPreferencesMenu={false}
    />
  );
}

describe("Add menu for a flat tag list", () => {
  it.each([
    { label: "Output", description: "a closed enum list" },
    { label: "Ignore", description: "a free-text list" },
  ])("reveals $description as an empty control, not a list holding one blank tag", ({ label }) => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);

    fireEvent.click(screen.getByRole("button", { name: /^Add$/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: label }));

    const field = screen.getByRole("combobox", { name: label });
    expect(field).toBeInTheDocument();
    expect(within(field.closest("[data-jsf-control]") ?? document.body).queryAllByRole("button", { name: /^Remove/ })).toHaveLength(0);
    expect(onValue).toHaveBeenLastCalledWith({ [label.toLowerCase()]: [] });
    expect(screen.queryByRole("menuitem", { name: label })).toBeNull();
  });

  it("keeps the revealed list on screen after a tag is picked and offers only the lists still hidden", () => {
    render(<Harness onValue={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: /^Add$/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Output" }));
    const field = screen.getByRole("combobox", { name: "Output" });
    fireEvent.click(within(field.parentElement as HTMLElement).getByRole("button", { name: "Toggle options" }));
    fireEvent.mouseDown(screen.getByRole("option", { name: /table/ }));

    expect(screen.getByRole("combobox", { name: "Output" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Add$/ }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Ignore"]);
  });
});
