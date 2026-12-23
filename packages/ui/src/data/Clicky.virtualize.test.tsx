import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ClickyTable } from "./Clicky";

const VIEWPORT = 400;
const ROW = 40;

// jsdom lays nothing out, so give the scroll container and rows a height for the
// window to be computed from.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const height = this.tagName === "TR" ? ROW : VIEWPORT;
    return { height, width: 800, top: 0, left: 0, right: 800, bottom: height, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
  });
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(VIEWPORT);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(VIEWPORT);
});
afterEach(() => vi.restoreAllMocks());

const tableOf = (count: number) => (
  <ClickyTable
    columns={[{ name: "ref", header: "Ref" }] as never}
    rows={Array.from({ length: count }, (_, i) => ({ cells: { ref: { kind: "text" as const, text: `row-${String(i).padStart(5, "0")}` } } }))}
  />
);

describe("ClickyTable with every row inline", () => {
  it("puts only the rows near the viewport of a large table in the DOM", () => {
    render(tableOf(5000));
    expect(screen.getByText("row-00000")).toBeInTheDocument();
    expect(screen.queryByText("row-04999")).not.toBeInTheDocument();
    expect(screen.getAllByText(/^row-/).length).toBeLessThan(60);
  });

  it("renders every row of a small table", () => {
    render(tableOf(50));
    expect(screen.getAllByText(/^row-/)).toHaveLength(50);
  });
});
