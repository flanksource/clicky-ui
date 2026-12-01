import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { SearchResult, SearchValues } from "./api";
import { QueryBar } from "./QueryBar";

const pin = "oipa.plan.guid=P1";
const own = "db.system=postgresql";
const result: SearchResult = { traces: [], total: 0, services: [], rootOperations: [], attributes: [{ value: own, count: 3 }] };

function bar(value: SearchValues, pinned?: SearchValues) {
  const onChange = vi.fn();
  render(<QueryBar value={value} sources={[{ id: "lab", name: "Lab", type: "opensearch" }]} runs={[]} result={result} allowRecords={false} onChange={onChange} onError={vi.fn()} {...(pinned ? { pinned } : {})} />);
  return onChange;
}

describe("the duration filter", () => {
  it("offers milliseconds for both bounds while it is empty", () => {
    bar({ source: "lab" });
    fireEvent.click(screen.getByRole("button", { name: /^Duration/ }));
    expect([screen.getByLabelText("Duration minimum unit"), screen.getByLabelText("Duration maximum unit")].map(select => (select as HTMLSelectElement).value)).toEqual(["ms", "ms"]);
  });
});

const lastChange = async (onChange: ReturnType<typeof vi.fn>) => {
  await waitFor(() => expect(onChange).toHaveBeenCalled());
  return onChange.mock.calls.at(-1)![0];
};

describe("the attributes tree", () => {
  it("lists each attribute key with its suggested values beneath it", () => {
    bar({ source: "lab" });
    fireEvent.click(screen.getByRole("button", { name: "Attributes" }));
    fireEvent.click(screen.getByText("db.system"));
    expect(screen.getByRole("button", { name: "postgresql" })).toBeInTheDocument();
  });

  it("promotes a chosen attribute into the search", async () => {
    const onChange = bar({ source: "lab" });
    fireEvent.click(screen.getByRole("button", { name: "Attributes" }));
    fireEvent.click(screen.getByText("db.system"));
    fireEvent.click(screen.getByRole("button", { name: "postgresql" }).querySelector('[data-tristate-region="include"]')!);
    expect(await lastChange(onChange)).toEqual({ attributes: { [own]: "include" }, offset: undefined });
  });
});

describe("a promoted attribute", () => {
  it("gets its own field, named by its key, and leaves the tree", () => {
    bar({ source: "lab", attributes: { [own]: "include" } });
    fireEvent.focus(screen.getByRole("combobox", { name: "db.system" }));
    expect(screen.getByRole("option", { name: (name) => name.includes("postgresql") })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(screen.getByRole("button", { name: "Attributes" }));
    expect(screen.queryByText("db.system", { selector: "[role=tree] *" })).not.toBeInTheDocument();
  });

  it("goes back to the tree when its field is cleared, keeping every other attribute", async () => {
    const onChange = bar({ source: "lab", attributes: { [own]: "include", "http.method=GET": "exclude" } });
    const field = screen.getByRole("combobox", { name: "db.system" }).closest<HTMLElement>('[data-filter-bar-item="attribute:db.system"]')!;
    fireEvent.click(within(field).getByRole("button", { name: "Clear" }));
    expect(await lastChange(onChange)).toEqual({ attributes: { "http.method=GET": "exclude" }, offset: undefined });
  });
});

describe("a pinned attribute", () => {
  it("is listed as selected in its own field and cannot be toggled off", () => {
    bar({ source: "lab", attributes: { [pin]: "include" } }, { attributes: { [pin]: "include" } });
    fireEvent.focus(screen.getByRole("combobox", { name: "oipa.plan.guid" }));
    expect(screen.getByRole("option", { name: (name) => name.includes("P1") })).toHaveAttribute("aria-disabled", "true");
  });

  it("is kept in the attributes whenever another one is chosen", async () => {
    const onChange = bar({ source: "lab", attributes: { [pin]: "include" } }, { attributes: { [pin]: "include" } });
    fireEvent.click(screen.getByRole("button", { name: "Attributes" }));
    fireEvent.click(screen.getByText("db.system"));
    fireEvent.click(screen.getByRole("button", { name: "postgresql" }).querySelector('[data-tristate-region="include"]')!);
    expect(await lastChange(onChange)).toEqual({ attributes: { [pin]: "include", [own]: "include" }, offset: undefined });
  });

  it("is not locked when the page pins nothing", () => {
    bar({ source: "lab", attributes: { [pin]: "include" } });
    fireEvent.focus(screen.getByRole("combobox", { name: "oipa.plan.guid" }));
    expect(screen.getByRole("option", { name: (name) => name.includes("P1") })).not.toHaveAttribute("aria-disabled", "true");
  });
});
