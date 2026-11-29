import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Clicky, type ClickyDocument } from "./Clicky";

const text = (value: string) => ({ kind: "text" as const, text: value });

const document: ClickyDocument = {
  version: 1,
  node: {
    kind: "table",
    columns: [
      { name: "service", label: "Service", maxWidthChars: 12 },
      { name: "region", label: "Region", maxWidthChars: 12, maxWidth: 400 },
      { name: "notes", label: "Notes" },
    ],
    rows: [
      {
        cells: {
          service: text("checkout-api"),
          region: text("eu-west-1"),
          notes: text("primary"),
        },
      },
    ],
  },
};

describe("Clicky table maxWidthChars", () => {
  it("bounds the DataTable cell at the column's character width", () => {
    render(<Clicky data={JSON.stringify(document)} />);

    expect(screen.getByText("checkout-api").closest("td")).toHaveStyle({ maxWidth: "12ch" });
  });

  it("lets the narrower of the pixel and character widths win", () => {
    render(<Clicky data={JSON.stringify(document)} />);

    expect((screen.getByText("eu-west-1").closest("td") as HTMLElement).style.maxWidth).toBe(
      "min(400px, 12ch)",
    );
  });

  it("keeps the default cell cap on a column that declares neither width", () => {
    render(<Clicky data={JSON.stringify(document)} />);

    expect(screen.getByText("primary").closest("td")).toHaveStyle({ maxWidth: "288px" });
  });
});
