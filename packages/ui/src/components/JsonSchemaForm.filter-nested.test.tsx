import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { JsonSchemaForm } from "./JsonSchemaForm";
import type { JsonSchemaObject } from "./json-schema-form-types";

// A mapping-shaped form: a top-level object, an object-item list whose items
// hold a nested list (so it opens as the item-form view), and a plain field.
const schema: JsonSchemaObject = {
  type: "object",
  properties: {
    policy: {
      type: "object",
      title: "Policy",
      properties: {
        PolicyNumber: { type: "string", title: "Policy number" },
        Status: { type: "string", title: "Status" },
      },
    },
    clients: {
      type: "array",
      title: "Clients",
      items: {
        type: "object",
        properties: {
          Name: { type: "string", title: "Name" },
          Title: { type: "string", title: "Title" },
          phones: {
            type: "array",
            title: "Phones",
            items: { type: "object", properties: { number: { type: "string", title: "Number" } } },
          },
        },
      },
    },
    email: { type: "string", title: "Email" },
  },
};

const value = {
  policy: { PolicyNumber: "P-1", Status: "Active" },
  clients: [
    { Name: "Ada Example", Title: "Ms", phones: [] },
    { Name: "Bo Example", Title: "Mr", phones: [] },
  ],
  email: "ada@example.com",
};

function filterBy(query: string) {
  const { container } = render(
    <JsonSchemaForm schema={schema} value={value} onChange={vi.fn()} showFilter persistPreferences={false} />,
  );
  fireEvent.change(screen.getByRole("textbox", { name: "Filter fields" }), { target: { value: query } });
  return [...container.querySelectorAll("label")]
    .filter((label) => document.getElementById(label.htmlFor)?.getAttribute("aria-label") !== "Filter fields")
    .map((label) => label.textContent?.trim())
    .filter(Boolean);
}

describe("nested field filtering", () => {
  it.each(["policy", "status"])("reveals a collapsed section while filtering for %s", (query) => {
    render(
      <JsonSchemaForm schema={schema} value={value} onChange={vi.fn()} showFilter
        persistPreferences={false}
        pre={[(field) => field.key === "policy" ? { ...field, collapsibleSection: true } : field]}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Collapse Policy" }));
    const filter = screen.getByRole("textbox", { name: "Filter fields" });
    fireEvent.change(filter, { target: { value: query } });
    expect(screen.getByRole("button", { name: "Collapse Policy" })).toBeDisabled();
    expect(screen.getByRole("textbox", { name: "Status" })).toBeVisible();
    fireEvent.change(filter, { target: { value: "" } });
    expect(screen.getByRole("button", { name: "Expand Policy" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Expand Policy" })).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("textbox", { name: "Status" })).not.toBeInTheDocument();
  });

  it("shows every list item's matching field and hides the fields that do not match", () => {
    expect(filterBy("title")).toEqual(["Title", "Title"]);
  });

  it("narrows a nested object to its matching fields", () => {
    expect(filterBy("status")).toEqual(["Status"]);
  });

  it("hides the list items that hold no matching field or value", () => {
    expect(filterBy("Ada")).toEqual(["Name", "Email"]);
  });

  it("keeps the whole subtree of a field whose own name matches", () => {
    expect(filterBy("policy")).toEqual(["Policy number", "Status"]);
  });
});
