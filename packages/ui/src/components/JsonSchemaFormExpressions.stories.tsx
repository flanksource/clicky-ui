import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, fireEvent, within } from "storybook/test";
import { UiFile, UiPlay } from "../icons";
import { InputField } from "./InputField";
import { JsonSchemaForm } from "./JsonSchemaForm";
import { expressionExtension, type TryExpressionProps, type ValueSource } from "./json-schema-form-expression";
import type { FormLayout, JsonSchemaObject, JsonSchemaProperty } from "./json-schema-form-types";

const CEL = { type: "object", required: ["$cel"], properties: { $cel: { type: "string" } } } as JsonSchemaProperty;
const FILE = { type: "object", required: ["$file"], properties: { $file: { type: "string" } } } as JsonSchemaProperty;
const or = (title: string, ...branches: JsonSchemaProperty[]) => ({ title, oneOf: [...branches, CEL] }) as JsonSchemaProperty;

const schema: JsonSchemaObject = {
  type: "object",
  required: ["text"],
  properties: {
    text: or("Text", { type: "string", examples: ["main"] }),
    number: or("Number", { type: "integer" }),
    pick: or("Pick list", { type: "string", enum: ["low", "medium", "high"] }),
    input: or("Text or file", { type: "string" }, FILE),
    on: or("Switch", { type: "boolean" }),
    choice: or("Choice", { type: "string", enum: ["required", "all", "none"], "x-enum-display": "segmented" }),
    tags: or("List", { type: "array", items: { type: "string" } }),
    limits: or("Settings", { type: "object", properties: { cpu: { type: "string", title: "CPU" }, memory: { type: "string", title: "Memory" } } }),
    computed: or("Computed", { type: "string" }),
    multiline: or("Computed over lines", { type: "string" }),
    if: { type: "string", format: "cel", title: "Always CEL" },
    args: { type: "array", title: "Items", items: or("", { type: "string" }, FILE) },
  },
} as JsonSchemaObject;

const VALUE = {
  text: "main", number: 3, pick: "medium", on: true, choice: "all", tags: ["one", "two"],
  computed: { $cel: "build.stdout.trim()" },
  multiline: { $cel: "steps.build.exitCode == 0\n  ? 'passed'\n  : 'failed'" },
  if: "exitCode == 0",
  args: ["--verbose", { $cel: "params.target" }, { $file: "testdata/input.json" }],
};

const file: ValueSource = {
  id: "file", label: "File", icon: UiFile,
  owns: (branch) => branch.properties?.$file !== undefined,
  matches: (value) => typeof value === "object" && value !== null && "$file" in value,
  seed: () => ({ $file: "" }),
  render: ({ field, value, onChange, fieldId, readOnly }) => (
    <InputField id={fieldId} prefix={field.prefix} value={(value as { $file: string }).$file} disabled={readOnly} placeholder="testdata/input.json" onChange={(next: string) => onChange({ $file: next })} />
  ),
};
const TryIt = ({ field, readOnly }: TryExpressionProps) => (
  <button type="button" aria-label={`Try ${field.label}`} title="Try it" disabled={readOnly} className="inline-flex h-5 w-5 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"><UiPlay /></button>
);
const extensions = [expressionExtension({ sources: [file], TryIt })];

function Demo({ mode = "inline", readOnly = false }: { mode?: FormLayout["mode"]; readOnly?: boolean }) {
  const [value, setValue] = useState<Record<string, unknown>>(VALUE);
  return (
    <div className="max-w-3xl space-y-4">
      <JsonSchemaForm schema={schema} value={value} onChange={setValue} extensions={extensions} readOnly={readOnly} layout={{ mode }} showPreferencesMenu={false} />
      <output className="block whitespace-pre-wrap font-mono text-xs">{JSON.stringify(value)}</output>
    </div>
  );
}

const meta = {
  title: "Extensions/Expressions",
  component: Demo,
  parameters: { docs: { description: { component: "`expressionExtension()` draws a field that takes a value or an expression (a union with a `{$cel}` branch) as the field its value is, with an icon that switches it to the expression." } } },
} satisfies Meta<typeof Demo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Inline: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    fireEvent.click(canvas.getByRole("button", { name: "Use CEL for Number" }));
    const field = await canvas.findByRole("textbox", { name: "Number" });
    fireEvent.change(field, { target: { value: "1 + 2" } });
    expect(JSON.parse(canvas.getByRole("status").textContent!)).toMatchObject({ number: { $cel: "1 + 2" } });
    fireEvent.click(canvas.getByRole("button", { name: "Use a plain value for Number" }));
    expect(JSON.parse(canvas.getByRole("status").textContent!)).toMatchObject({ number: 3 });
  },
};
export const Stacked: Story = { args: { mode: "stacked" } };
export const Properties: Story = { args: { mode: "properties" } };
export const ReadOnly: Story = { args: { readOnly: true } };
