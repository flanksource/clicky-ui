import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { JsonSchemaForm } from "./JsonSchemaForm";
import type { JsonSchemaObject, JsonSchemaProperty } from "./json-schema-form-types";
import type { PreExtension } from "./json-schema-form-runtime-types";
import { setFallbackIconProvider } from "../data/icon-fallback";

// A step list over many kinds: each item is one branch of a oneOf, told apart by
// a `kind` const. The exec branch alone does not require its kind, so a step
// with no kind is an exec step.
const branch = (kind: string, extra: Record<string, JsonSchemaProperty>, required = true): JsonSchemaProperty => ({
  type: "object",
  title: kind,
  description: `Runs a ${kind} step`,
  "x-icon": `icon-${kind}`,
  required: required ? ["kind"] : [],
  properties: { kind: { const: kind }, name: { type: "string", title: "Name" }, ...extra },
});

const KINDS = ["test", "lint", "ai", "query", "browser", "services", "exec"] as const;
const BRANCHES: JsonSchemaProperty[] = KINDS.map((kind) =>
  kind === "exec"
    ? branch(kind, { exec: { type: "string", title: "Exec" } }, false)
    : kind === "test"
      ? branch(kind, { paths: { type: "array", title: "Paths", items: { type: "string" } } })
      : kind === "lint"
        ? branch(kind, {
            linters: { type: "array", title: "Linters", items: { type: "string" } },
            fix: { type: "boolean", title: "Fix", default: false },
          })
        : branch(kind, {}),
);

const schema: JsonSchemaObject = {
  type: "object",
  properties: {
    steps: {
      type: "array",
      title: "Steps",
      "x-item": { title: ["name"], noun: "step", nounPlural: "steps" },
      items: { oneOf: BRANCHES },
    },
  },
};

function Form({ initial, onValue }: { initial: unknown[]; onValue?: (steps: unknown[]) => void }) {
  const [value, setValue] = useState<Record<string, unknown>>({ steps: initial });
  return (
    <JsonSchemaForm
      schema={schema}
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue?.(next.steps as unknown[]);
      }}
    />
  );
}

// The row's disclosure button (its move/remove actions name the row too).
const header = (title: string) => {
  const row = screen.getAllByRole("button", { name: new RegExp(title) }).find((button) => button.hasAttribute("aria-expanded"));
  if (!row) throw new Error(`no row titled ${title}`);
  return row;
};

describe("array of union items", () => {
  it("collapses each item to a row titled by x-item and marked by the branch it matches", () => {
    render(<Form initial={[{ name: "unit tests", exec: "go test ./..." }, { kind: "test", name: "suite" }]} />);

    expect(header("unit tests")).toBeInTheDocument();
    expect(header("suite")).toBeInTheDocument();
    expect(screen.queryByText("Item 1")).toBeNull();
    // The row's glyph names the branch: the kindless step is exec, the other test.
    expect(within(header("unit tests")).getByTitle("exec")).toBeInTheDocument();
    expect(within(header("suite")).getByTitle("test")).toBeInTheDocument();
  });

  it("names an untitled item by the branch it takes, not by its position", () => {
    render(<Form initial={[{ kind: "lint", linters: ["tsc"] }]} />);

    expect(header("lint")).toBeInTheDocument();
    expect(screen.queryByText("Item 1")).toBeNull();
  });

  it("opens a row onto a searchable kind picker and the matched branch's fields", () => {
    render(<Form initial={[{ kind: "test", name: "suite", paths: ["./x"] }]} />);

    fireEvent.click(header("suite"));

    expect(screen.getByRole("combobox", { name: /format/i })).toBeInTheDocument();
    expect(screen.getByText("Paths")).toBeInTheDocument();
    expect(screen.queryByText("Linters")).toBeNull();
  });

  it("keeps the values the new kind declares when the kind changes, and drops the rest", () => {
    let steps: unknown[] = [];
    render(<Form initial={[{ kind: "test", name: "suite", paths: ["./x"] }]} onValue={(next) => (steps = next)} />);
    fireEvent.click(header("suite"));

    const picker = screen.getByRole("combobox", { name: /format/i });
    fireEvent.focus(picker);
    fireEvent.change(picker, { target: { value: "lint" } });
    fireEvent.mouseDown(screen.getByRole("option", { name: /lint/ }));

    expect(steps).toEqual([{ kind: "lint", name: "suite" }]);
    expect(screen.getByText("Linters")).toBeInTheDocument();
  });

  it("adds an empty item, which the branch that needs no discriminator takes", () => {
    let steps: unknown[] = [];
    render(<Form initial={[]} onValue={(next) => (steps = next)} />);

    fireEvent.click(screen.getByRole("button", { name: /add step/i }));

    expect(steps).toEqual([{}]);
    expect(screen.getByText("Exec")).toBeInTheDocument();
  });

  it("offers no duplicate once the list is at maxItems", () => {
    const capped: JsonSchemaObject = { ...schema, properties: { steps: { ...schema.properties!.steps!, maxItems: 1 } } };
    render(<JsonSchemaForm schema={capped} value={{ steps: [{ kind: "lint", name: "suite" }] }} onChange={() => {}} />);

    expect(screen.queryByRole("button", { name: /duplicate/i })).toBeNull();
  });

  it("labels a row's shared field by the union's own x-enum-labels", () => {
    const labelled: JsonSchemaObject = {
      type: "object",
      properties: {
        steps: {
          type: "array",
          "x-item": { title: ["name"] },
          items: {
            properties: { name: { type: "string", enum: ["db"], "x-enum-labels": { db: "Database" } } },
            oneOf: BRANCHES,
          },
        },
      },
    };
    render(<JsonSchemaForm schema={labelled} value={{ steps: [{ kind: "lint", name: "db" }] }} onChange={() => {}} />);

    expect(header("Database")).toBeInTheDocument();
  });

  it("gives a host's own row summary the icon of the branch the item takes", () => {
    setFallbackIconProvider(({ name }) => <i data-icon={name} />);
    const toned: PreExtension = (field) =>
      field.key === "steps" ? { ...field, itemSummary: ({ index }) => ({ title: `Step ${index + 1}`, glyph: { tone: "success" } }) } : field;
    render(<JsonSchemaForm schema={schema} value={{ steps: [{ kind: "lint" }, { exec: "make" }] }} onChange={() => {}} pre={[toned]} />);

    expect(header("Step 1").querySelector("[data-icon]")?.getAttribute("data-icon")).toBe("icon-lint");
    expect(header("Step 2").querySelector("[data-icon]")?.getAttribute("data-icon")).toBe("icon-exec");
    setFallbackIconProvider(null);
  });
});
