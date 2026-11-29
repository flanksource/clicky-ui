import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Clicky, type ClickyDocument } from "./Clicky";

const processTags = [
  { key: "host.arch", type: "string", value: "amd64" },
  { key: "host.name", type: "string", value: "checkout-api-7d9" },
  { key: "os.type", type: "string", value: "linux" },
  { key: "telemetry.sdk.language", type: "string", value: "go" },
];

function keyValuesDocument(source: string): ClickyDocument {
  return {
    version: 1,
    node: {
      kind: "table",
      columns: [
        { name: "service", label: "Service" },
        { name: "process.tags", label: "Process tags", type: "key_values" },
      ],
      rows: [
        {
          cells: {
            service: { kind: "text", text: "checkout-api", plain: "checkout-api" },
            "process.tags": { kind: "text", text: source, plain: source },
          },
        },
      ],
    },
  };
}

describe("Clicky key_values cells", () => {
  it("render a JSON-string key/value list as tag pills, not a definition list", () => {
    const { container } = render(
      <Clicky data={keyValuesDocument(JSON.stringify(processTags))} />,
    );

    const cell = screen.getByText("host.arch").closest("td");
    if (!cell) throw new Error("Expected the process.tags cell");

    expect(cell.querySelector("dl")).toBeNull();
    expect(container.querySelector("dl")).toBeNull();
    expect(within(cell).getByText("amd64")).toBeInTheDocument();
    expect(within(cell).getByText("host.name")).toBeInTheDocument();
    expect(within(cell).getByText("checkout-api-7d9")).toBeInTheDocument();
  });

  it("collapse tags beyond the visible limit into a +N overflow badge, like the DataTable Tags story", () => {
    render(<Clicky data={keyValuesDocument(JSON.stringify(processTags))} />);

    const cell = screen.getByText("host.arch").closest("td");
    if (!cell) throw new Error("Expected the process.tags cell");

    expect(within(cell).getByText("+1")).toBeInTheDocument();
    expect(within(cell).queryByText("telemetry.sdk.language")).toBeNull();
  });

  it("leave out tags whose value is empty, but keep false and zero", () => {
    const tags = [
      { key: "tags", value: [] },
      { key: "labels", value: {} },
      { key: "note", value: "" },
      { key: "missing", value: null },
      { key: "cached", value: false },
      { key: "retries", value: 0 },
    ];
    render(<Clicky data={keyValuesDocument(JSON.stringify(tags))} />);

    const cell = screen.getByText("cached").closest("td");
    if (!cell) throw new Error("Expected the process.tags cell");
    for (const empty of ["tags", "labels", "note", "missing"]) {
      expect(within(cell).queryByText(empty)).toBeNull();
    }
    expect(within(cell).getByText("retries")).toBeInTheDocument();
  });

  it("shows a dash when every tag is empty", () => {
    render(<Clicky data={keyValuesDocument(JSON.stringify([{ key: "tags", value: [] }]))} />);
    expect(screen.queryByText("tags")).toBeNull();
    expect(screen.getByText("—")).toBeInTheDocument();
  });
});
