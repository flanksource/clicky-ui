import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { JsonSchemaForm } from "./JsonSchemaForm";
import type { JsonSchemaObject } from "./json-schema-form-types";

const schema: JsonSchemaObject = {
  type: "object",
  properties: {
    writableRoots: {
      type: "array",
      title: "Writable roots",
      items: { type: "string" },
      "x-array-display": "list",
    },
  },
};

function Harness({
  onChange,
  formSchema = schema,
  initial = { writableRoots: ["/workspace", "/cache"] },
}: {
  onChange: (value: Record<string, unknown>) => void;
  formSchema?: JsonSchemaObject;
  initial?: Record<string, unknown>;
}) {
  const [value, setValue] = useState<Record<string, unknown>>(initial);
  return (
    <JsonSchemaForm
      schema={formSchema}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      showPreferencesMenu={false}
    />
  );
}

describe("JsonSchemaForm compact lists", () => {
  it("renders list values as removable tags in one combobox, not as numbered rows", () => {
    render(<Harness onChange={vi.fn()} />);
    expect({
      tags: ["Remove /workspace", "Remove /cache"].map((name) => screen.queryByRole("button", { name }) !== null),
      combobox: screen.queryByRole("combobox", { name: "Writable roots" }) !== null,
      rows: screen.queryByRole("textbox", { name: "Item 1" }),
      addItem: screen.queryByRole("button", { name: "Add item" }),
      group: screen.queryByRole("group", { name: "Writable roots" }),
    }).toEqual({ tags: [true, true], combobox: true, rows: null, addItem: null, group: null });
  });

  it("adds a typed value as a tag and removes a tag by its button", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByRole("combobox", { name: "Writable roots" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "/artifacts" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith({ writableRoots: ["/workspace", "/cache", "/artifacts"] });

    fireEvent.click(screen.getByRole("button", { name: "Remove /cache" }));
    expect(onChange).toHaveBeenLastCalledWith({ writableRoots: ["/workspace", "/artifacts"] });
  });

  it("filters the options of a string enum list as the user types, committing only a listed value", () => {
    const onChange = vi.fn();
    render(
      <Harness
        onChange={onChange}
        formSchema={{
          type: "object",
          properties: {
            states: {
              type: "array",
              title: "States",
              "x-array-display": "list",
              items: { type: "string", enum: ["policy:active", "policy:lapsed", "claim:open"] },
            },
          },
        }}
        initial={{ states: ["policy:active"] }}
      />,
    );
    const input = screen.getByRole("combobox", { name: "States" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "claim" } });
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["claim:open"]);
    fireEvent.mouseDown(screen.getByRole("option", { name: "claim:open" }));
    expect(onChange).toHaveBeenLastCalledWith({ states: ["policy:active", "claim:open"] });
  });

  it("looks the options of a multi lookup list up as the user types", async () => {
    const onChange = vi.fn();
    const lookupFetcher = vi.fn(async ({ query }: { query: string }) =>
      ["jms", "logs.api"].filter((name) => name.includes(query)).map((name) => ({ value: name, label: name })),
    );
    render(
      <JsonSchemaForm
        schema={{
          type: "object",
          properties: {
            imports: {
              type: "array",
              title: "Imports",
              items: { type: "string" },
              "x-array-display": "list",
              "x-clicky-lookup": { url: "/api/v1/profiles", filter: "profile", multi: true },
            },
          },
        }}
        value={{ imports: [] }}
        onChange={onChange}
        lookupFetcher={lookupFetcher}
        showPreferencesMenu={false}
      />,
    );
    const input = screen.getByRole("combobox", { name: "Imports" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "logs" } });
    await waitFor(
      () => expect(lookupFetcher).toHaveBeenCalledWith(expect.objectContaining({ query: "logs" })),
      { timeout: 4000 },
    );
    await waitFor(() => expect(screen.queryByRole("option", { name: "jms" })).toBeNull());
    fireEvent.mouseDown(await screen.findByRole("option", { name: "logs.api" }));
    expect(onChange).toHaveBeenLastCalledWith({ imports: ["logs.api"] });
  });

  it("still refuses a list whose items are not strings", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() =>
      render(
        <JsonSchemaForm
          schema={{ type: "object", properties: { counts: { type: "array", "x-array-display": "list", items: { type: "integer", enum: [1, 2] } } } }}
          value={{ counts: [1] }}
          onChange={vi.fn()}
          showPreferencesMenu={false}
        />,
      ),
    ).toThrow(/counts uses x-array-display list without string items/);
    spy.mockRestore();
  });

  it("offers no tag removal for a read-only list", () => {
    render(
      <JsonSchemaForm
        schema={schema}
        value={{ writableRoots: ["/workspace"] }}
        readOnly
        showPreferencesMenu={false}
      />,
    );
    expect(screen.queryByRole("button", { name: /Remove|Add item/ })).not.toBeInTheDocument();
  });
});
