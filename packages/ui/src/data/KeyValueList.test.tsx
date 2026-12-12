import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { KeyValueList, type KeyValueListItem } from "./KeyValueList";

const ITEMS: KeyValueListItem[] = [
  { key: "name", label: "Name", value: "Acme Holdings Ltd" },
  { key: "tax", label: "Tax number", value: "—" },
  { key: "phone", label: "Phone", value: "" },
  { key: "fax", label: "Fax", value: null },
  { key: "web", label: "Website", value: undefined },
  { key: "ccy", label: "Currency", value: "NZD" },
  { key: "zero", label: "Open invoices", value: 0 },
];

function termsOf(container: HTMLElement) {
  return Array.from(container.querySelectorAll("dt")).map((dt) => dt.textContent);
}

describe("KeyValueList", () => {
  it("keeps empty-looking values by default", () => {
    const { container } = render(<KeyValueList items={ITEMS} />);
    expect(termsOf(container)).toEqual(["Name", "Tax number", "Phone", "Fax", "Website", "Currency", "Open invoices"]);
  });

  it("hideEmpty skips null, undefined, empty string and em dash, but keeps zero", () => {
    const { container } = render(<KeyValueList items={ITEMS} hideEmpty />);
    expect(termsOf(container)).toEqual(["Name", "Currency", "Open invoices"]);
  });

  it("shows the empty message when hideEmpty leaves nothing", () => {
    render(<KeyValueList items={[{ key: "a", label: "A", value: "—" }]} hideEmpty emptyMessage="Nothing recorded" />);
    expect(screen.getByText("Nothing recorded")).toBeInTheDocument();
  });

  it("renders the grid layout as a two-column definition list with label above value", () => {
    const { container } = render(<KeyValueList items={ITEMS.slice(0, 1).concat(ITEMS.slice(5, 6))} layout="grid" />);
    const list = container.querySelector("dl");
    expect(list).toHaveAttribute("data-layout", "grid");
    expect(list?.className).toContain("sm:grid-cols-2");
    const first = within(list as HTMLElement).getByText("Name").parentElement;
    expect(first).toHaveTextContent("NameAcme Holdings Ltd");
  });

  it("defaults to the bordered rows layout", () => {
    const { container } = render(<KeyValueList items={ITEMS.slice(0, 1)} />);
    expect(container.querySelector("dl")).toHaveAttribute("data-layout", "rows");
  });
});
