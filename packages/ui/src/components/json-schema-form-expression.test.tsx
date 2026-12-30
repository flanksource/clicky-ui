import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { JsonSchemaForm } from "./JsonSchemaForm";
import { defineFormExtension, type FormExtension } from "./json-schema-form-extension-api";
import { expressionExtension, type TryExpressionProps } from "./json-schema-form-expression";
import { ValueSourceButton } from "./json-schema-form-expression-input";
import type { JsonSchemaObject, JsonSchemaProperty } from "./json-schema-form-types";

const CEL = { type: "object", required: ["$cel"], properties: { $cel: { type: "string" } }, additionalProperties: false } as JsonSchemaProperty;
const FILE = { type: "object", required: ["$file"], properties: { $file: { type: "string" } }, additionalProperties: false } as JsonSchemaProperty;
const or = (title: string, ...branches: JsonSchemaProperty[]) => ({ title, oneOf: [...branches, CEL] }) as JsonSchemaProperty;

const file = {
  id: "file",
  label: "File",
  owns: (branch: JsonSchemaProperty) => branch.properties?.$file !== undefined,
  matches: (value: unknown) => typeof value === "object" && value !== null && "$file" in value,
  seed: () => ({ $file: "" }),
  render: ({ field, value, onChange, fieldId }: Parameters<NonNullable<FormExtension["formats"]>[string]>[0]) => (
    <span>{field.prefix}<input id={fieldId} value={(value as { $file: string }).$file} onChange={(event) => onChange({ $file: event.target.value })} /></span>
  ),
};

function Harness({ properties, initial = {}, onChange, extension = expressionExtension({ sources: [file] }), readOnly = false, required = [], mode = "inline" }: {
  properties: Record<string, JsonSchemaProperty>; initial?: Record<string, unknown>; onChange?: (next: Record<string, unknown>) => void;
  extension?: FormExtension | null; readOnly?: boolean; required?: string[]; mode?: "inline" | "properties";
}) {
  const [value, setValue] = useState(initial);
  const [extensions] = useState(() => (extension ? [extension] : []));
  return (
    <>
      <JsonSchemaForm schema={{ type: "object", properties, required } as JsonSchemaObject} value={value} extensions={extensions} readOnly={readOnly} layout={{ mode }} showPreferencesMenu={false}
        onChange={(next) => { setValue(next); onChange?.(next); }} />
      <button type="button" onClick={() => setValue({ list: [...(value.list as unknown[])].reverse() })}>Reverse</button>
      <output>{JSON.stringify(value)}</output>
    </>
  );
}

const written = () => JSON.parse(screen.getByRole("status").textContent!) as Record<string, unknown>;
const toggle = (name: string) => screen.getByRole("button", { name });
const inInput = (button: HTMLElement) => button.closest("[data-jsf-control]") !== null;
const inLabel = (button: HTMLElement) => button.closest("[data-jsf-label]") !== null;

describe("expressionExtension", () => {
  it("keeps a row's plain value when switching from grid to inline form", () => {
    const items = { type: "object", properties: { name: or("Name", { type: "string" }) } };
    render(<Harness properties={{ list: { type: "array", title: "List", "x-layout": "table", items } as JsonSchemaProperty }} initial={{ list: [{ name: "hi" }] }} />);
    fireEvent.click(toggle("Use CEL for Name"));
    fireEvent.click(toggle("View options for List"));
    fireEvent.click(screen.getByRole("menuitem", { name: /Inline form/ }));
    const row = document.querySelector<HTMLElement>("[data-accordion-row]")!;
    fireEvent.click(within(row).getByRole("button", { expanded: false }));
    fireEvent.click(toggle("Use a plain value for Name"));
    expect(written()).toEqual({ list: [{ name: "hi" }] });
  });

  it("discards expression history when an ordinary edit matches a displaced value", () => {
    const props = { schema: { type: "object", properties: { name: or("Name", { type: "string" }) } } as JsonSchemaObject,
      extensions: [expressionExtension()], onChange: vi.fn() };
    const form = (name: unknown) => <JsonSchemaForm {...props} value={{ name }} />;
    const { rerender } = render(form("original"));
    fireEvent.click(toggle("Use CEL for Name"));
    rerender(form({ $cel: "" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "old expression" } });
    rerender(form({ $cel: "old expression" }));
    fireEvent.click(toggle("Use a plain value for Name"));
    rerender(form("replacement"));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "original" } });
    rerender(form("original"));
    fireEvent.click(toggle("Use CEL for Name"));
    expect(props.onChange).toHaveBeenLastCalledWith({ name: { $cel: "" } });
  });

  it("resolves conditional object fields from the unsaved plain draft", () => {
    const plain: JsonSchemaProperty = {
      type: "object", properties: { kind: { type: "string", title: "Kind" } },
      if: { properties: { kind: { const: "on" } }, required: ["kind"] },
      then: { properties: { extra: { type: "string", title: "Extra" } }, required: ["extra"] },
    };
    render(<Harness mode="properties" properties={{ name: or("Name", plain) }} initial={{ name: { $cel: "saved" } }} />);
    fireEvent.click(toggle("Edit Name"));
    fireEvent.click(toggle("Use a plain value for Name"));
    fireEvent.change(screen.getByRole("textbox", { name: "Kind" }), { target: { value: "on" } });
    expect(screen.getByRole("textbox", { name: /^Extra/ })).toHaveAttribute("aria-required", "true");
    expect(written()).toEqual({ name: { $cel: "saved" } });
  });

  it("keeps later extensions' suffix and number coercion settings in a property draft", () => {
    const onChange = vi.fn();
    const units = defineFormExtension({ name: "units", pre: [(field) => ({ ...field, coerceNumber: false, suffix: "kg" })] });
    render(<JsonSchemaForm schema={{ type: "object", properties: { mass: or("Mass", { type: "number" }) } }}
      value={{ mass: 1 }} onChange={onChange} extensions={[expressionExtension(), units]} layout={{ mode: "properties" }} showPreferencesMenu={false} />);
    fireEvent.click(toggle("Edit Mass"));
    const input = screen.getByRole("textbox");
    fireEvent.change(input, { target: { value: "12" } });
    fireEvent.blur(input);
    expect(screen.getByText("kg")).toBeVisible();
    fireEvent.click(toggle("Save Mass"));
    expect(onChange).toHaveBeenLastCalledWith({ mass: "12" });
  });

  it("leaves disabled destinations unavailable on a direct switch", () => {
    const onPick = vi.fn();
    render(<ValueSourceButton label="Name" value="plain" onPick={onPick}
      options={[{ id: "plain", label: "Plain" }, { id: "expression", label: "CEL", disabled: true }]} />);
    const button = toggle("Use CEL for Name");
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(onPick).not.toHaveBeenCalled();
  });

  it("keeps a host-disabled plain input disabled", () => {
    render(<JsonSchemaForm schema={{ type: "object", properties: { name: or("Name", { type: "string" }) } }}
      value={{ name: "locked" }} onChange={vi.fn()} pre={[(field) => ({ ...field, disabled: true })]} extensions={[expressionExtension()]} />);
    expect(screen.getByDisplayValue("locked")).toBeDisabled();
  });

  it("keeps an empty expression string in a stacked list", () => {
    render(<Harness properties={{ list: { type: "array", "x-array-display": "stacked", items: { type: "string", format: "cel" } } }} initial={{ list: ["true"] }} />);
    fireEvent.change(screen.getByDisplayValue("true"), { target: { value: "" } });
    expect(written()).toEqual({ list: [""] });
  });

  it("does not restore another row's draft when equal expressions swap positions", () => {
    render(<Harness properties={{ list: { type: "array", items: or("", { type: "string" }) } }} initial={{ list: ["one", "two"] }} />);
    for (const button of screen.getAllByRole("button", { name: /^Use CEL/ })) fireEvent.click(button);
    expect(written()).toEqual({ list: [{ $cel: "" }, { $cel: "" }] });
    fireEvent.click(toggle("Reverse"));
    fireEvent.click(screen.getAllByRole("button", { name: /^Use a plain value/ })[0]!);
    expect(written()).toEqual({ list: ["", { $cel: "" }] });
  });

  it("drops the removed row's draft when both plain values are empty", () => {
    render(<Harness properties={{ list: { type: "array", items: or("", { type: "string" }) } }}
      initial={{ list: [{ $cel: "first" }, { $cel: "second" }] }} />);
    for (const button of screen.getAllByRole("button", { name: /^Use a plain value/ })) fireEvent.click(button);
    expect(written()).toEqual({ list: ["", ""] });
    fireEvent.click(toggle("Remove item 1"));
    fireEvent.click(screen.getByRole("button", { name: /^Use CEL/ }));
    expect(written()).toEqual({ list: [{ $cel: "" }] });
  });

  it.each([
    ["text", or("Field", { type: "string" }), "textbox", "input"],
    ["number", or("Field", { type: "number" }), "textbox", "input"],
    ["enum", or("Field", { type: "string", enum: ["a", "b"] }), "combobox", "input"],
    ["boolean", or("Field", { type: "boolean" }), "switch", "label"],
    ["segmented enum", or("Field", { type: "string", enum: ["a", "b"], "x-enum-display": "segmented" }), "radiogroup", "label"],
  ])("draws a %s field as itself with the icon in the %s", (_kind, prop, role, place) => {
    render(<Harness properties={{ field: prop }} />);
    const button = toggle("Use CEL for Field");
    expect({ control: screen.getAllByRole(role).length, input: inInput(button), label: inLabel(button), formats: screen.queryByRole("radiogroup", { name: "Field format" }) })
      .toEqual({ control: 1, input: place === "input", label: place === "label", formats: null });
  });

  it.each([
    ["list", or("Field", { type: "array", items: { type: "string" } })],
    ["object", or("Field", { type: "object", properties: { name: { type: "string", title: "Name" } } })],
  ])("puts the icon beside the label of a %s", (_kind, prop) => {
    render(<Harness properties={{ field: prop }} />);
    expect(inLabel(toggle("Use CEL for Field"))).toBe(true);
  });

  it("switches to an expression and back, keeping what each held", () => {
    render(<Harness properties={{ name: or("Name", { type: "string" }) }} initial={{ name: "hi" }} />);
    fireEvent.click(toggle("Use CEL for Name"));
    expect(written()).toEqual({ name: { $cel: "" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: "build.stdout" } });
    expect(written()).toEqual({ name: { $cel: "build.stdout" } });
    fireEvent.click(toggle("Use a plain value for Name"));
    expect(written()).toEqual({ name: "hi" });
    fireEvent.click(toggle("Use CEL for Name"));
    expect(written()).toEqual({ name: { $cel: "build.stdout" } });
  });

  it.each([
    ["field", { name: or("Name", { type: "string" }) }, { name: "hi" }, { name: { $cel: "a" } }],
    ["list item", { list: { type: "array", title: "List", items: or("", { type: "string" }) } as JsonSchemaProperty }, { list: ["hi", "other"] }, { list: [{ $cel: "a" }, "other"] }],
    ["field of a list item", { list: { type: "array", title: "List", "x-array-display": "stacked", items: { type: "object", properties: { name: or("Name", { type: "string" }) } } } as JsonSchemaProperty }, { list: [{ name: "hi" }] }, { list: [{ name: { $cel: "a" } }] }],
  ])("keeps what a %s held when the host reads its document again after every edit", (_kind, properties, initial, computed) => {
    function Document() {
      const [text, setText] = useState(JSON.stringify(initial));
      const [extensions] = useState(() => [expressionExtension()]);
      return <><JsonSchemaForm schema={{ type: "object", properties } as JsonSchemaObject} value={JSON.parse(text) as Record<string, unknown>} onChange={(next) => setText(JSON.stringify(next))} extensions={extensions} layout={{ mode: "inline" }} showPreferencesMenu={false} /><output>{text}</output></>;
    }
    render(<Document />);
    fireEvent.click(screen.getAllByRole("button", { name: /^Use CEL/ })[0]!);
    fireEvent.change(document.querySelector("textarea")!, { target: { value: "a" } });
    expect(written()).toEqual(computed);
    fireEvent.click(screen.getByRole("button", { name: /^Use a plain value/ }));
    expect(written()).toEqual(initial);
    fireEvent.click(screen.getAllByRole("button", { name: /^Use CEL/ })[0]!);
    expect(written()).toEqual(computed);
  });

  it("keeps the keyboard on the icon across a switch", async () => {
    render(<Harness properties={{ name: or("Name", { type: "string" }) }} />);
    toggle("Use CEL for Name").focus();
    fireEvent.click(toggle("Use CEL for Name"));
    await waitFor(() => expect(document.activeElement).toBe(toggle("Use a plain value for Name")));
  });

  it("leaves an optional field out when it goes back to nothing, and seeds a required one", () => {
    render(<Harness properties={{ a: or("A", { type: "string" }), b: or("B", { type: "string" }) }} required={["b"]} initial={{ a: { $cel: "x" }, b: { $cel: "y" } }} />);
    fireEvent.click(toggle("Use a plain value for A"));
    fireEvent.click(toggle("Use a plain value for B"));
    expect(written()).toEqual({ b: "" });
    fireEvent.change(screen.getByRole("textbox", { name: "A" }), { target: { value: "x" } });
    fireEvent.change(screen.getByRole("textbox", { name: "A" }), { target: { value: "" } });
    expect(written()).toEqual({ b: "" });
  });

  it("offers a menu when there are more than two ways to give the value", async () => {
    render(<Harness properties={{ input: or("Input", { type: "string" }, FILE) }} initial={{ input: "hi" }} />);
    fireEvent.click(toggle("How Input is given: Plain"));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Plain", "CEL", "File"]);
    fireEvent.click(within(menu).getByRole("menuitem", { name: "File" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Input" }), { target: { value: "a.json" } });
    expect(written()).toEqual({ input: { $file: "a.json" } });
    fireEvent.click(toggle("How Input is given: File"));
    fireEvent.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Plain" }));
    expect(written()).toEqual({ input: "hi" });
  });

  it("keeps the choice between the other branches", () => {
    render(<Harness properties={{ field: or("Field", { type: "string", title: "One" }, { type: "array", title: "Pairs", items: { type: "object", properties: { a: { type: "string" } } } }) }} />);
    expect({ formats: within(screen.getByRole("radiogroup", { name: "Field format" })).getAllByRole("radio").map((radio) => radio.textContent), label: inLabel(toggle("Use CEL for Field")) })
      .toEqual({ formats: ["One", "Pairs"], label: true });
  });

  it("does not bring a value back in another item's row once the list is reordered", () => {
    render(<Harness properties={{ list: { type: "array", title: "List", items: or("", { type: "string" }) } }} initial={{ list: ["one", "two"] }} />);
    fireEvent.click(screen.getAllByRole("button", { name: /^Use CEL/ })[0]!);
    expect(written()).toEqual({ list: [{ $cel: "" }, "two"] });
    fireEvent.click(screen.getByRole("button", { name: "Reverse" }));
    fireEvent.click(screen.getByRole("button", { name: /^Use a plain value/ }));
    expect(written()).toEqual({ list: ["two", ""] });
    fireEvent.click(screen.getAllByRole("button", { name: /^Use CEL/ })[0]!);
    fireEvent.click(screen.getByRole("button", { name: /^Use a plain value/ }));
    expect(written()).toEqual({ list: ["two", ""] });
  });

  it("does not bring a value back in the row that takes a removed one's place when the host reads its document again", () => {
    const item = { type: "object", properties: { name: or("Name", { type: "string" }) } } as JsonSchemaProperty;
    function Document() {
      const [text, setText] = useState(JSON.stringify({ list: [{ name: "one" }, { name: "two" }] }));
      const [extensions] = useState(() => [expressionExtension()]);
      return <><JsonSchemaForm schema={{ type: "object", properties: { list: { type: "array", title: "List", "x-array-display": "cards", items: item } } } as JsonSchemaObject} value={JSON.parse(text) as Record<string, unknown>} onChange={(next) => setText(JSON.stringify(next))} extensions={extensions} layout={{ mode: "inline" }} showPreferencesMenu={false} /><output>{text}</output></>;
    }
    render(<Document />);
    for (const button of screen.getAllByRole("button", { name: "Use CEL for Name" })) fireEvent.click(button);
    fireEvent.click(screen.getAllByRole("button", { name: /^Remove/ })[0]!);
    fireEvent.click(toggle("Use a plain value for Name"));
    expect(written()).toEqual({ list: [{}] });
  });

  it("offers the switch of a section without a title", () => {
    render(<Harness properties={{ field: or("", { type: "object", properties: { name: { type: "string", title: "Name" } } }) }} initial={{ field: { name: "hi" } }} />);
    fireEvent.click(screen.getByRole("button", { name: /^Use CEL/ }));
    expect(written()).toEqual({ field: { $cel: "" } });
  });

  it.each([
    ["text", { type: "string" }, "saved"],
    ["switch", { type: "boolean" }, true],
  ] as const)("keeps a switch of a %s in the properties layout until it is saved", (_kind, plain, saved) => {
    render(<Harness mode="properties" properties={{ name: or("Name", plain as JsonSchemaProperty) }} initial={{ name: saved }} />);
    const edit = () => fireEvent.click(screen.getByRole("button", { name: "Edit Name" }));
    const compute = () => {
      edit();
      fireEvent.click(toggle("Use CEL for Name"));
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "build.ok" } });
    };
    compute();
    expect(written()).toEqual({ name: saved });
    fireEvent.click(toggle("Cancel editing Name"));
    expect(written()).toEqual({ name: saved });
    compute();
    fireEvent.click(toggle("Save Name"));
    expect(written()).toEqual({ name: { $cel: "build.ok" } });
    edit();
    fireEvent.click(toggle("Use a plain value for Name"));
    fireEvent.click(toggle("Save Name"));
    expect(written()).toEqual({ name: saved });
  });

  it("puts the icon beside a control whose label is not drawn", () => {
    render(<Harness properties={{ list: { type: "array", title: "List", "x-layout": "table", items: { type: "object", properties: { on: or("On", { type: "boolean" }) } } } as JsonSchemaProperty }} initial={{ list: [{ on: true }] }} />);
    fireEvent.click(toggle("Use CEL for On"));
    expect(written()).toEqual({ list: [{ on: { $cel: "" } }] });
  });

  it("draws an always-CEL field with a fixed icon and the host's try button", () => {
    const TryIt = ({ value, always, onChange }: TryExpressionProps) => <button type="button" onClick={() => onChange("true")}>{`Try ${value} ${String(always)}`}</button>;
    const Host = expressionExtension({ TryIt });
    render(<Harness extension={Host} properties={{ if: { type: "string", format: "cel", title: "If" }, name: or("Name", { type: "string" }) }} initial={{ if: "a\nb", name: { $cel: "c" } }} />);
    expect({ rows: (screen.getByRole("textbox", { name: "If" }) as HTMLTextAreaElement).rows, toggles: screen.queryByRole("button", { name: /for If$/ }) }).toEqual({ rows: 2, toggles: null });
    fireEvent.click(screen.getByRole("button", { name: /^Try a/ }));
    fireEvent.click(screen.getByRole("button", { name: "Try c false" }));
    expect(written()).toEqual({ if: "true", name: { $cel: "true" } });
  });

  it("shows no buttons in a read-only form", () => {
    render(<Harness readOnly properties={{ name: or("Name", { type: "string" }), on: or("On", { type: "boolean" }) }} initial={{ name: { $cel: "build.stdout" }, on: true }} />);
    expect({ shown: screen.getByText("build.stdout").tagName !== "TEXTAREA", buttons: screen.queryAllByRole("button", { name: /CEL|plain/ }) }).toEqual({ shown: true, buttons: [] });
  });

  it("previews an expression as its text in the properties layout", () => {
    render(<Harness mode="properties" properties={{ if: { type: "string", format: "cel", title: "If" }, name: or("Name", { type: "string" }) }} initial={{ if: "a == b", name: { $cel: "build.stdout" } }} />);
    expect([screen.queryByText("a == b") !== null, screen.queryByText("build.stdout") !== null, screen.queryByText("$cel")]).toEqual([true, true, null]);
  });

  it("leaves a host's own format, and a form without it, alone", () => {
    const own = defineFormExtension({ name: "own", formats: { own: ({ field }) => <span>own {field.label}</span> } });
    const { rerender } = render(<Harness key="own" extension={{ ...own, pre: expressionExtension().pre! }} properties={{ url: { ...or("Url", { type: "string" }), format: "own" } }} />);
    expect([screen.queryByText("own Url") !== null, screen.queryByRole("button", { name: /CEL/ })]).toEqual([true, null]);
    const onChange = vi.fn();
    rerender(<Harness key="none" extension={null} onChange={onChange} properties={{ name: or("Name", { type: "string" }) }} />);
    expect([screen.queryByRole("radiogroup", { name: "Name format" }) !== null, screen.queryByRole("button", { name: /CEL/ }), onChange.mock.calls]).toEqual([true, null, []]);
  });
});
