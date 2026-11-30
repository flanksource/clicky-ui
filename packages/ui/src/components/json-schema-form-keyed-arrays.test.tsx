import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { JsonSchemaForm } from "./JsonSchemaForm";
import type { JsonSchemaObject } from "./json-schema-form-types";

function keyedSchema(count: number, itemless = false): JsonSchemaObject {
  return {
    type: "object",
    properties: Object.fromEntries(
      ["Person", "Employer", "Trust", "Partner"].slice(0, count).map((key) => [
        key,
        {
          type: "array",
          title: `${key} clients`,
          ...(!itemless && { items: { type: "object", properties: { Name: { type: "string" } } } }),
        },
      ]),
    ),
  };
}

function Harness({ count, initial = {}, itemless = false }: { count: number; initial?: Record<string, unknown>; itemless?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <JsonSchemaForm
      schema={keyedSchema(count, itemless)}
      value={value}
      onChange={setValue}
      showPreferencesMenu={false}
    />
  );
}

describe("inferred keyed-array objects", () => {
  it("keeps three array properties in the ordinary form", () => {
    render(<Harness count={3} />);
    expect(screen.queryByRole("combobox", { name: "Add item" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add item" })).toHaveLength(3);
  });

  it("does not count a hidden key toward the arrays that collapse into an Add menu", () => {
    // Four arrays, one hidden by the consumer: three are rendered, which is the
    // ordinary form, so each keeps its own add button.
    render(
      <JsonSchemaForm
        schema={keyedSchema(4)}
        value={{}}
        onChange={() => undefined}
        hiddenKeys={["Partner"]}
        showPreferencesMenu={false}
      />,
    );
    expect(screen.queryByRole("button", { name: "Add" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Add item" })).toHaveLength(3);
    expect(screen.queryByText("Partner clients")).not.toBeInTheDocument();
  });

  it("hides four empty sections and offers their keys from one Add menu", () => {
    render(<Harness count={4} />);
    expect(screen.queryByRole("button", { name: "Add item" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Person clients", "Employer clients", "Trust clients", "Partner clients"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Employer clients" }));
    expect(screen.getByText("Employer clients")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add item" })).toBeInTheDocument();
    expect(screen.queryByText("Person clients")).not.toBeInTheDocument();
  });

  it("retains an existing array section and its own add button, offering only the hidden empty arrays", () => {
    render(<Harness count={4} initial={{ Person: [{ Name: "Alice" }] }} />);
    expect(screen.getByText("Person clients")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add item" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Employer clients", "Trust clients", "Partner clients"]);
  });

  it("puts a section's Add menu in the section header row as a plus button", () => {
    const sectioned: JsonSchemaObject = { type: "object", properties: { clients: { ...keyedSchema(4), title: "Clients" } } };
    render(<JsonSchemaForm schema={sectioned} value={{}} onChange={() => undefined} layout={{ mode: "stacked" }} showPreferencesMenu={false} />);
    const add = screen.getByRole("button", { name: "Add" });
    expect({ heading: add.closest("[data-jsf-section-heading]")?.textContent, text: add.textContent }).toEqual({ heading: "ClientsAdd", text: "Add" });
  });

  describe("with layout.emptyArrays = add-menu", () => {
    const schema: JsonSchemaObject = {
      type: "object",
      properties: {
        name: { type: "string", title: "Name" },
        tags: { type: "array", title: "Tags", items: { type: "object", properties: { label: { type: "string" } } } },
        states: {
          type: "object",
          title: "States",
          properties: { include: { type: "array", title: "Include", items: { type: "string" } } },
        },
      },
    };
    function MenuHarness({ initial = {} }: { initial?: Record<string, unknown> }) {
      const [value, setValue] = useState(initial);
      return <JsonSchemaForm schema={schema} value={value} onChange={setValue} layout={{ mode: "stacked", emptyArrays: "add-menu" }} showPreferencesMenu={false} />;
    }
    const addButtons = () => screen.getAllByRole("button", { name: /^Add$/ });

    it("hides every empty array and offers it from one Add menu at the top of its form or section", () => {
      render(<MenuHarness />);
      expect(screen.queryByText("Tags")).not.toBeInTheDocument();
      expect(screen.queryByText("Include")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Add item" })).not.toBeInTheDocument();
      const [formAdd, sectionAdd] = addButtons();
      expect(formAdd!.compareDocumentPosition(screen.getByText("Name")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(sectionAdd!.compareDocumentPosition(screen.getByText("States")) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    });

    it("adds the first item from the menu, after which the array adds inline", () => {
      render(<MenuHarness />);
      fireEvent.click(addButtons()[0]!);
      fireEvent.click(screen.getByRole("menuitem", { name: "Tags" }));
      expect(screen.getByText("Tags")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Add item" })).toBeInTheDocument();
      expect(addButtons()).toHaveLength(1);
    });
  });

  it("adds a scalar item when an array schema omits items", () => {
    render(<Harness count={4} itemless />);
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Person clients" }));
    expect(screen.getByText("Person clients")).toBeInTheDocument();
  });
});
