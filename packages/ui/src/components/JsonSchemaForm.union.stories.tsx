import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fireEvent, within } from "storybook/test";
import { JsonSchemaForm } from "./JsonSchemaForm";
import type { JsonSchemaObject, JsonSchemaProperty } from "./json-schema-form-types";

const ownerRef: JsonSchemaProperty = {
  title: "Field reference", type: "object", additionalProperties: false, required: ["kind", "name"],
  properties: { kind: { title: "Kind", enum: ["policy", "plan"] }, name: { title: "Name", type: "string" } },
};

// A named union whose first branch is itself a union of a field answer and a
// calculation (an inlined `$ref` composition with no title of its own).
const schema: JsonSchemaObject = {
  properties: {
    dueDate: {
      title: "Due date",
      oneOf: [
        {
          title: "Date answer",
          oneOf: [
            { title: "Field Answer", type: "object", unevaluatedProperties: false, required: ["type", "fieldRef"], properties: { type: { title: "Type", const: "field" }, fieldRef: ownerRef } },
            { allOf: [{ title: "Calculation Answer", type: "object", unevaluatedProperties: false, required: ["type", "calculation"], properties: { type: { title: "Type", const: "calculation" }, calculation: { title: "Calculation", type: "string" } } }] },
          ],
        },
        { title: "Open questions", type: "object", additionalProperties: false, required: ["open"], properties: { open: { title: "Open", type: "array", items: { type: "string" } } } },
        { title: "Not applicable", type: "object", additionalProperties: false, required: ["notApplicable"], properties: { notApplicable: { title: "Reason", type: "string" } } },
      ],
    },
  },
};

// A step whose `kind` picks one of more branches than a segmented control
// fits, each with an icon and a description: the gavel fixture step list.
const stepKind = (kind: string, icon: string, description: string, field: string): JsonSchemaProperty => ({
  title: kind, description, "x-icon": icon, type: "object", required: ["kind"],
  properties: { kind: { const: kind }, name: { title: "Name", type: "string" }, [field]: { title: field, type: "string" } },
});

const stepsSchema: JsonSchemaObject = {
  properties: {
    step: {
      title: "Step",
      oneOf: [
        stepKind("exec", "terminal", "Run a script or executable and assert on its output.", "script"),
        stepKind("query", "database", "Run a query profile against a connection.", "connection"),
        stepKind("test", "beaker", "Run gavel test over packages.", "focus"),
        stepKind("lint", "list-checks", "Run gavel lint over files.", "linters"),
        stepKind("ai", "robot-ai", "Have an AI verifier grade the change against criteria.", "prompt"),
        stepKind("browser", "browser", "Drive a browser over CDP.", "session"),
        stepKind("pull_request", "git-pr", "Read or update a pull request.", "url"),
        stepKind("form", "form", "Ask a person to fill a form while the run waits.", "title"),
      ],
    },
  },
};

function UnionHarness({ schema: shown = schema, initial = {} }: { schema?: JsonSchemaObject; initial?: Record<string, unknown> }) {
  const [value, setValue] = useState<Record<string, unknown>>(initial);
  return <div className="max-w-xl space-y-3">
    <JsonSchemaForm schema={shown} value={value} onChange={setValue} showPreferencesMenu={false} />
    <pre role="status" className="text-xs">{JSON.stringify(value)}</pre>
  </div>;
}

const meta = {
  title: "JsonSchemaForm/Union",
  component: UnionHarness,
} satisfies Meta<typeof UnionHarness>;

export default meta;
type Story = StoryObj<typeof meta>;

export const NestedObjectBranches: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const format = canvas.getByRole("radiogroup", { name: "Due date format" });
    await expect(within(format).getAllByRole("radio").map((option) => option.textContent))
      .toEqual(["Field Answer", "Calculation Answer", "Open questions", "Not applicable"]);
    fireEvent.click(within(format).getByRole("radio", { name: "Field Answer" }));
    fireEvent.change(canvas.getByRole("textbox", { name: /^Name/ }), { target: { value: "DueDate" } });
    await expect(canvas.getByRole("radio", { name: "Field Answer" })).toBeChecked();
    await expect(canvas.queryByRole("textbox", { name: /^Type/ })).not.toBeInTheDocument();
    await expect(canvas.getByRole("status")).toHaveTextContent('{"dueDate":{"type":"field","fieldRef":{"name":"DueDate"}}}');
  },
};

// More branches than a segmented control fits: a searchable combobox whose
// options carry each branch's icon and description.
export const ManyBranchesCombobox: Story = {
  args: { schema: stepsSchema, initial: { step: { kind: "exec" } } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const picker = canvas.getByRole("combobox", { name: "Step format" });
    await expect(picker).toHaveValue("exec");
    fireEvent.focus(picker);
    fireEvent.change(picker, { target: { value: "connection" } });
    const options = within(document.body).getAllByRole("option");
    await expect(options.map((option) => option.textContent)).toEqual(["queryRun a query profile against a connection."]);
    fireEvent.mouseDown(options[0]!);
    await expect(canvas.getByRole("status")).toHaveTextContent('{"step":{"kind":"query"}}');
  },
};
