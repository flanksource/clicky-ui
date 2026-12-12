import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FieldDiff, FieldDiffValue, type FieldDiffRow } from "./FieldDiff";
import { valuesEqual } from "./field-diff-model";

const ROWS: FieldDiffRow[] = [
  { field: "Name", before: "Office supplies", after: "Office supplies", location: "accounts.name" },
  { field: "Tax type", before: "INPUT2", after: "NONE", location: "accounts.taxType" },
  { field: "Description", before: "", after: "Stationery and consumables" },
  { field: "Parent", before: undefined, after: "6000" },
  { field: "Tracking", before: { region: "NZ" }, after: { region: "NZ" } },
];

const rowOf = (field: string) => screen.getByText(field).closest("tr") as HTMLElement;

describe("valuesEqual", () => {
  it.each([
    ["equal strings", "a", "a", true],
    ["different strings", "a", "b", false],
    ["equal nested objects regardless of key order", { a: 1, b: [1, 2] }, { b: [1, 2], a: 1 }, true],
    ["objects that differ deeply", { a: { b: 1 } }, { a: { b: 2 } }, false],
    ["arrays of different length", [1], [1, 2], false],
    ["empty string and null", "", null, false],
    ["undefined and null", undefined, null, false],
    ["number and its string", 10, "10", false],
  ])("%s", (_name, a, b, expected) => {
    expect(valuesEqual(a, b)).toBe(expected);
  });
});

describe("FieldDiff", () => {
  it("renders a row per field with before, after and location columns", () => {
    render(<FieldDiff rows={ROWS} />);
    const headings = screen.getAllByRole("columnheader").map((cell) => cell.textContent);
    expect(headings).toEqual(["Field", "Before", "After", "Location"]);
    const cells = within(rowOf("Tax type")).getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells).toEqual(["INPUT2", "NONE", "accounts.taxType"]);
  });

  it("marks only the rows whose value changed", () => {
    render(<FieldDiff rows={ROWS} />);
    const changed = ROWS.map((row) => [row.field, rowOf(row.field).getAttribute("data-changed")]);
    expect(changed).toEqual([
      ["Name", "false"],
      ["Tax type", "true"],
      ["Description", "true"],
      ["Parent", "true"],
      ["Tracking", "false"],
    ]);
  });

  it("announces a changed row to screen readers", () => {
    render(<FieldDiff rows={ROWS} />);
    expect(within(rowOf("Tax type")).getByText("changed")).toHaveClass("sr-only");
    expect(within(rowOf("Name")).queryByText("changed")).toBeNull();
  });

  it("lets a row override the computed change flag", () => {
    render(<FieldDiff rows={[{ field: "Amount", before: "10.0", after: "10.00", changed: false }]} />);
    expect(rowOf("Amount")).toHaveAttribute("data-changed", "false");
  });

  it("describes absent and empty values instead of rendering nothing", () => {
    render(<FieldDiff rows={ROWS} />);
    expect(within(rowOf("Parent")).getByText("absent")).toBeInTheDocument();
    expect(within(rowOf("Description")).getByText("empty")).toBeInTheDocument();
  });

  it("renders structured values as JSON", () => {
    render(<FieldDiff rows={ROWS} />);
    expect(within(rowOf("Tracking")).getAllByText('{"region":"NZ"}')).toHaveLength(2);
  });

  it("hands each value to a custom renderer with its row and side", () => {
    render(
      <FieldDiff
        rows={[{ field: "Rate", before: "0.15", after: "0.155" }]}
        renderValue={(value, { row, side }) => (
          <span data-testid={`${row.field}-${side}`}>{`${(Number(value) * 100).toFixed(1)}%`}</span>
        )}
      />,
    );
    expect(screen.getByTestId("Rate-before")).toHaveTextContent("15.0%");
    expect(screen.getByTestId("Rate-after")).toHaveTextContent("15.5%");
  });

  it("omits the location column when no row has a location and honours custom headings", () => {
    render(
      <FieldDiff
        rows={[{ field: "Rate", before: "1", after: "2" }]}
        columnLabels={{ field: "Setting", before: "Expected", after: "Actual" }}
      />,
    );
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Setting", "Expected", "Actual"]);
  });

  it("shows the empty message when there are no rows", () => {
    render(<FieldDiff rows={[]} emptyMessage="Nothing differs" />);
    expect(screen.getByText("Nothing differs")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("FieldDiffValue", () => {
  it("is the default renderer a custom one can fall back to", () => {
    render(<FieldDiffValue value="NONE" />);
    expect(screen.getByText("NONE")).toBeInTheDocument();
  });
});
