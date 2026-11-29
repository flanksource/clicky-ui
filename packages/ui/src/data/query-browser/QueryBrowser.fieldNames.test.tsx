import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryBrowser } from "./QueryBrowser";
import type { QueryBrowserCompletion } from "./QueryBrowser.completion";
import type { JsonSchemaObject } from "../../components/json-schema-form-types";

// The OpenTelemetry browser options, as the server's BrowserOptions emits them.
const optionsSchema: JsonSchemaObject = {
  type: "object",
  properties: {
    sourceExcludes: {
      type: "array",
      title: "Source excludes",
      items: { type: "string" },
      "x-clicky-field-names": true,
    },
    tags: { type: "array", title: "Tags", items: { type: "string" } },
  },
};

const inspected: QueryBrowserCompletion = {
  kind: "json-fields",
  vocabulary: "opensearch",
  fields: [
    { name: "traceID", types: ["keyword"] },
    { name: "process.serviceName", types: ["keyword"] },
    { name: "startTimeMillis", types: ["date"] },
  ],
};

function setup(completion: QueryBrowserCompletion | undefined) {
  const execute = vi.fn().mockResolvedValue({ rows: [] });
  render(
    <QueryBrowser
      id="field-names"
      initialQuery="{}"
      language="json"
      execute={execute}
      optionsSchema={optionsSchema}
      {...(completion ? { completion } : {})}
    />,
  );
  return { execute };
}

function openOptions(label: string) {
  const input = screen.getByRole("combobox", { name: label });
  fireEvent.focus(input);
  fireEvent.keyDown(input, { key: "ArrowDown" });
  return input;
}

describe("QueryBrowser field-name option lists", () => {
  beforeEach(() => window.localStorage.clear());

  it("offers the inspected index's field names, sorted and typed, for a list marked x-clicky-field-names", async () => {
    setup(inspected);
    openOptions("Source excludes");
    const listbox = await screen.findByRole("listbox");
    const options = within(listbox).getAllByRole("option");
    expect(options).toHaveLength(3);
    [
      ["process.serviceName", "keyword"],
      ["startTimeMillis", "date"],
      ["traceID", "keyword"],
    ].forEach(([name, type], index) => {
      expect(within(options[index]!).getByText(name!)).toBeInTheDocument();
      expect(within(options[index]!).getByText(type!)).toBeInTheDocument();
    });
  });

  it("still commits a typed wildcard that names no inspected field", async () => {
    const { execute } = setup(inspected);
    const input = openOptions("Source excludes");
    fireEvent.change(input, { target: { value: "process.*" } });
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Run" }));
    await waitFor(() =>
      expect(execute).toHaveBeenCalledWith(
        expect.objectContaining({ options: { sourceExcludes: ["process.*"] } }),
      ),
    );
  });

  it("leaves an unmarked list and an uninspected index as free text lists", () => {
    setup(undefined);
    openOptions("Source excludes");
    expect(screen.queryByRole("listbox")).toBeNull();
    openOptions("Tags");
    expect(screen.queryByRole("listbox")).toBeNull();
  });
});
