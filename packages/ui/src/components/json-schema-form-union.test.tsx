import { useState } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JsonSchemaForm } from "./JsonSchemaForm";
import { setFallbackIconProvider } from "../data/icon-fallback";
import { clickyIconProvider } from "../icons/registry";

beforeAll(() => setFallbackIconProvider(clickyIconProvider()));
afterAll(() => setFallbackIconProvider(null));
import type { JsonSchemaProperty } from "./json-schema-form-types";

const scalarBranches: JsonSchemaProperty[] = [{ type: "string" }, { type: "number" }, { type: "boolean" }];

function ScalarForm({ schema, initial }: { schema: JsonSchemaProperty; initial: unknown }) {
  const [value, setValue] = useState({ parameter: initial });
  return <>
    <JsonSchemaForm schema={{ properties: { parameter: { ...schema, title: "Parameter" } } }} value={value}
      onChange={(next) => setValue({ parameter: next.parameter })} showPreferencesMenu={false} />
    <output>{JSON.stringify(value)}</output>
  </>;
}

describe("scalar union controls", () => {
  it.each<JsonSchemaProperty>([
    { anyOf: scalarBranches },
    { oneOf: scalarBranches },
    { type: ["string", "number", "boolean"] },
  ])("edits strings without a variant selector for %j", (schema) => {
    render(<ScalarForm schema={schema} initial="Credit Note" />);
    expect(screen.queryByRole("radiogroup", { name: "Parameter format" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Parameter" }), { target: { value: "01" } });
    expect(screen.getByRole("status")).toHaveTextContent('{"parameter":"01"}');
  });

  it("edits numbers as numbers without a variant selector", () => {
    render(<ScalarForm schema={{ anyOf: scalarBranches }} initial={0} />);
    expect(screen.queryByRole("radiogroup", { name: "Parameter format" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Parameter" }), { target: { value: "12.5" } });
    expect(screen.getByRole("status")).toHaveTextContent('{"parameter":12.5}');
  });

  it("edits booleans as booleans without a variant selector", () => {
    render(<ScalarForm schema={{ anyOf: scalarBranches }} initial={false} />);
    expect(screen.queryByRole("radiogroup", { name: "Parameter format" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Parameter" }));
    expect(screen.getByRole("status")).toHaveTextContent('{"parameter":true}');
  });

  it("uses the first declared type for an unset value without committing a default", () => {
    render(<ScalarForm schema={{ anyOf: scalarBranches }} initial={undefined} />);
    expect(screen.getByRole("textbox", { name: "Parameter" })).toHaveValue("");
    expect(screen.queryByRole("radiogroup", { name: "Parameter format" })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("{}");
  });

  it("keeps explicit choices for named scalar branches", () => {
    render(<ScalarForm schema={{ anyOf: [{ type: "string", title: "Command" }, { type: "boolean", title: "Toggle" }] }} initial="read" />);
    fireEvent.click(screen.getByRole("radio", { name: "Toggle" }));
    expect(screen.getByRole("status")).toHaveTextContent('{"parameter":false}');
  });
});

describe("string or list of strings", () => {
  const company: JsonSchemaProperty = { oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }] };
  const commit = (text: string) => {
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: "," });
  };

  it.each<[string, JsonSchemaProperty]>([
    ["oneOf", company],
    ["anyOf, array first", { anyOf: [{ type: "array", items: { type: "string" } }, { type: "string" }] }],
  ])("renders one tag field with no format switch (%s)", (_, schema) => {
    render(<ScalarForm schema={schema} initial="Acme" />);
    expect(screen.queryByRole("radiogroup", { name: "Parameter format" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Acme" })).toBeInTheDocument();
  });

  it("keeps one tag as the string form and writes a second as the list form", () => {
    render(<ScalarForm schema={company} initial={undefined} />);
    commit("Acme");
    expect(screen.getByRole("status")).toHaveTextContent('{"parameter":"Acme"}');
    commit("Globex");
    expect(screen.getByRole("status")).toHaveTextContent('{"parameter":["Acme","Globex"]}');
  });

  it("unsets the value when the last tag is removed", () => {
    render(<ScalarForm schema={company} initial="Acme" />);
    fireEvent.click(screen.getByRole("button", { name: "Remove Acme" }));
    expect(screen.getByRole("status")).toHaveTextContent("{}");
  });

  it.each<[string, JsonSchemaProperty]>([
    ["a formatted string", { oneOf: [{ type: "string", format: "date" }, { type: "array", items: { type: "string" } }] }],
    ["an enum list", { oneOf: [{ type: "string" }, { type: "array", items: { type: "string", enum: ["a", "b"] } }] }],
  ])("keeps the format switch for %s, whose one value and list differ", (_, schema) => {
    render(<ScalarForm schema={schema} initial={undefined} />);
    expect(screen.getByRole("radiogroup", { name: "Parameter format" })).toBeInTheDocument();
  });
});

const ownerRef: JsonSchemaProperty = {
  type: "object", additionalProperties: false, required: ["kind", "name"],
  properties: { kind: { title: "Kind", enum: ["policy", "plan"] }, name: { title: "Name", type: "string" } },
};
const fieldAnswer: JsonSchemaProperty = {
  title: "Field Answer", type: "object", unevaluatedProperties: false, required: ["type", "fieldRef"],
  properties: { type: { title: "Type", const: "field" }, fieldRef: { title: "Field reference", ...ownerRef } },
};
const calculationAnswer: JsonSchemaProperty = {
  title: "Calculation Answer", type: "object", unevaluatedProperties: false, required: ["type", "calculation"],
  properties: { type: { title: "Type", const: "calculation" }, calculation: { title: "Calculation", type: "string" } },
};
const dueDate: JsonSchemaProperty = {
  oneOf: [
    { title: "Date answer", description: "A field or a calculation.", oneOf: [fieldAnswer, { allOf: [calculationAnswer], properties: { calculation: { title: "Calculation", type: "string" } } }] },
    { title: "Open questions", type: "object", additionalProperties: false, required: ["open"], properties: { open: { title: "Open", type: "array", items: { type: "string" } } } },
    { title: "Not applicable", type: "object", additionalProperties: false, required: ["notApplicable"], properties: { notApplicable: { title: "Reason", type: "string" } } },
  ],
};

describe("untitled branch labels", () => {
  const labels = () =>
    within(screen.getByRole("radiogroup", { name: "Parameter format" })).getAllByRole("radio").map((option) => option.textContent);

  it.each<[string, JsonSchemaProperty, string[]]>([
    ["a keyword or a list", { oneOf: [{ type: "string", enum: ["all"] }, { type: "array", items: { type: ["string", "integer"] } }] }, ["All", "List"]],
    ["a const or an object", { oneOf: [{ const: "none" }, { type: "object", properties: { a: { type: "string" } } }] }, ["None", "Object"]],
    ["a choice or a number list", { oneOf: [{ type: "string", enum: ["a", "b"] }, { type: "array", items: { type: "number" } }] }, ["Choice", "List"]],
    ["two objects", { oneOf: [{ type: "object", properties: { a: { type: "string" } } }, { type: "object", properties: { b: { type: "string" } } }] }, ["Object 1", "Object 2"]],
  ])("names %s by what each branch holds", (_, schema, want) => {
    render(<ScalarForm schema={schema} initial={undefined} />);
    expect(labels()).toEqual(want);
  });
});

describe("object union controls", () => {
  it("offers nested union branches as one flat segmented choice labelled by their titles", () => {
    render(<ScalarForm schema={dueDate} initial={undefined} />);
    expect(screen.getAllByRole("radiogroup", { name: "Parameter format" })).toHaveLength(1);
    const options = within(screen.getByRole("radiogroup", { name: "Parameter format" })).getAllByRole("radio").map((option) => option.textContent);
    expect(options).toEqual(["Field Answer", "Calculation Answer", "Open questions", "Not applicable"]);
  });

  it("keeps the chosen object branch while its required fields are filled in", () => {
    render(<ScalarForm schema={dueDate} initial={undefined} />);
    fireEvent.click(screen.getByRole("radio", { name: "Field Answer" }));
    fireEvent.change(screen.getByRole("textbox", { name: /^Name/ }), { target: { value: "DueDate" } });
    expect(screen.getByRole("radio", { name: "Field Answer" })).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent('{"parameter":{"type":"field","fieldRef":{"name":"DueDate"}}}');
  });

  it("selects the branch whose discriminator const and closed keys fit the value", () => {
    render(<ScalarForm schema={dueDate} initial={{ notApplicable: "No premiums" }} />);
    expect(screen.getByRole("radio", { name: "Not applicable" })).toBeChecked();
  });

  it("picks among too many branches to segment with a searchable combobox carrying each branch's icon and description", () => {
    const branches = Array.from({ length: 7 }, (_, i): JsonSchemaProperty => ({
      title: `Branch ${i + 1}`, description: `Does thing ${i + 1}`, "x-icon": "terminal",
      type: "object", required: ["kind"], properties: { kind: { const: `b${i + 1}` }, [`k${i}`]: { type: "string" } },
    }));
    render(<ScalarForm schema={{ oneOf: branches }} initial={{ kind: "b1" }} />);
    expect(screen.queryByRole("radiogroup", { name: "Parameter format" })).not.toBeInTheDocument();
    const picker = screen.getByRole("combobox", { name: "Parameter format" });
    expect(picker).toHaveValue("Branch 1");
    fireEvent.focus(picker);
    fireEvent.change(picker, { target: { value: "thing 6" } });
    const options = screen.getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual(["Branch 6Does thing 6"]);
    expect(options[0]!.querySelector("svg")).not.toBeNull();
    fireEvent.mouseDown(options[0]!);
    expect(screen.getByRole("status")).toHaveTextContent('{"parameter":{"kind":"b6"}}');
  });

  it("writes an object-valued literal branch's constant when it is picked", () => {
    const automatic = { kind: "auto" };
    const schema: JsonSchemaProperty = {
      oneOf: [
        { title: "Manual", type: "object", properties: { kind: { const: "manual" }, value: { type: "string" } } },
        { title: "Automatic", type: "object", const: automatic },
      ],
    };
    render(<ScalarForm schema={schema} initial={{ kind: "manual", value: "x" }} />);

    fireEvent.click(screen.getByRole("radio", { name: "Automatic" }));
    expect(screen.getByRole("radio", { name: "Automatic" })).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent('{"parameter":{"kind":"auto"}}');
  });

  it("does not render a satisfied const discriminator as an editable field", () => {
    render(<ScalarForm schema={dueDate} initial={{ type: "field", fieldRef: { kind: "policy", name: "DueDate" } }} />);
    expect(screen.getByRole("radio", { name: "Field Answer" })).toBeChecked();
    expect(screen.queryByRole("textbox", { name: /^Type/ })).not.toBeInTheDocument();
  });
});
