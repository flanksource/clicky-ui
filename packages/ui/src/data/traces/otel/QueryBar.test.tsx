import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { SearchValues } from "./api";
import type { FilterOffer, TraceLookup } from "./lookup";
import { QueryBar } from "./QueryBar";

const pin = "oipa.plan.guid=P1";
const own = "db.system=postgresql";
const offers: Record<string, FilterOffer["options"]> = {
  attributes: [{ value: "db.system", label: "db.system" }], "attribute:db.system": [{ value: own, label: "postgresql", count: 3 }], services: [{ value: "web", label: "web" }],
};
const lookup = (): TraceLookup => ({ offer: vi.fn((filter: string) => ({ options: offers[filter] ?? [], loading: false, truncated: false })), open: vi.fn(), search: vi.fn(() => Promise.resolve([])) });

function bar(value: SearchValues, pinned?: SearchValues, asked = lookup()) {
  const onChange = vi.fn();
  render(<QueryBar value={value} sources={[{ id: "lab", name: "Lab", type: "opensearch" }]} runs={[]} lookup={asked} allowRecords={false} onChange={onChange} onError={vi.fn()} {...(pinned ? { pinned } : {})} />);
  return onChange;
}

describe("the duration filter", () => {
  it("offers milliseconds for both bounds while it is empty", () => {
    bar({ source: "lab" });
    fireEvent.click(screen.getByRole("button", { name: /^Span duration/ }));
    expect([screen.getByLabelText("Span duration minimum unit"), screen.getByLabelText("Span duration maximum unit")].map(select => (select as HTMLSelectElement).value)).toEqual(["ms", "ms"]);
  });
});

const lastChange = async (onChange: ReturnType<typeof vi.fn>) => {
  await waitFor(() => expect(onChange).toHaveBeenCalled());
  return onChange.mock.calls.at(-1)![0];
};

const choose = (field: string, option: string) => {
  fireEvent.focus(screen.getByRole("combobox", { name: field }));
  fireEvent.click(screen.getByRole("option", { name: (name) => name.includes(option) }));
};

describe("options", () => {
  it("are asked for when a filter opens, and not before", async () => {
    const asked = lookup();
    bar({ source: "lab", and: [{}] }, undefined, asked);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(asked.open).not.toHaveBeenCalled();
    fireEvent.focus(within(screen.getByRole("group", { name: "And span 2" })).getByRole("combobox", { name: "Service" }));
    await waitFor(() => expect(asked.open).toHaveBeenCalledExactlyOnceWith("services", 1));
  });

  it("promote a chosen attribute into the search", async () => {
    const onChange = bar({ source: "lab" });
    choose("Attributes", "db.system");
    expect(await lastChange(onChange)).toEqual({ attributes: { "db.system": "include" }, offset: undefined });
  });
});

describe("a further span", () => {
  it("is added empty", () => {
    const onChange = bar({ source: "lab", services: { api: "include" }, and: [{ statuses: { error: "include" } }] });
    fireEvent.click(screen.getByRole("button", { name: "And another span…" }));
    expect(onChange).toHaveBeenLastCalledWith({ and: [{ statuses: { error: "include" } }, {}] });
  });

  it("is changed on its own", async () => {
    const onChange = bar({ source: "lab", services: { api: "include" }, and: [{ statuses: { error: "include" } }] });
    const second = within(screen.getByRole("group", { name: "And span 2" }));
    fireEvent.focus(second.getByRole("combobox", { name: "Service" }));
    fireEvent.click(screen.getByRole("option", { name: (name) => name.includes("web") }));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ and: [{ statuses: { error: "include" }, services: { web: "include" } }], offset: undefined }));
  });
});

describe("a promoted attribute", () => {
  it("gets its own field, named by its key, and leaves the list", () => {
    bar({ source: "lab", attributes: { [own]: "include" } });
    fireEvent.focus(screen.getByRole("combobox", { name: "db.system" }));
    expect(screen.getByRole("option", { name: (name) => name.includes("postgresql") })).toHaveAttribute("aria-selected", "true");
    fireEvent.blur(screen.getByRole("combobox", { name: "db.system" }));
    fireEvent.focus(screen.getByRole("combobox", { name: "Attributes" }));
    expect(screen.queryByRole("option", { name: "db.system" })).not.toBeInTheDocument();
  });

  it("goes back to the list when its field is cleared, keeping every other attribute", async () => {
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
    choose("Attributes", "db.system");
    expect(await lastChange(onChange)).toEqual({ attributes: { [pin]: "include", "db.system": "include" }, offset: undefined });
  });

  it("is not locked when the page pins nothing", () => {
    bar({ source: "lab", attributes: { [pin]: "include" } });
    fireEvent.focus(screen.getByRole("combobox", { name: "oipa.plan.guid" }));
    expect(screen.getByRole("option", { name: (name) => name.includes("P1") })).not.toHaveAttribute("aria-disabled", "true");
  });
});

it("removes a further span", () => {
  const onChange = bar({ source: "lab", and: [{ statuses: { error: "include" } }] });
  fireEvent.click(screen.getByRole("button", { name: "Remove span 2" }));
  expect(onChange).toHaveBeenLastCalledWith({ and: [], offset: undefined });
});

it("keeps every edit made before the host renders the first one back", async () => {
  const onChange = bar({ source: "lab", and: [{}, {}] });
  const choose = (group: HTMLElement) => {
    fireEvent.focus(within(group).getByRole("combobox", { name: "Service" }));
    fireEvent.click(screen.getByRole("option", { name: (name) => name.includes("web") }));
    fireEvent.keyDown(within(group).getByRole("combobox", { name: "Service" }), { key: "Escape" });
  };
  choose(screen.getByRole("group", { name: "And span 2" }));
  choose(screen.getByRole("group", { name: "And span 3" }));
  await waitFor(() => expect(onChange).toHaveBeenLastCalledWith({ and: [{ services: { web: "include" } }, { services: { web: "include" } }], offset: undefined }));
});

it("does not offer a promoted attribute again when attributes are searched", async () => {
  const asked = { ...lookup(), search: vi.fn(() => Promise.resolve([{ value: "db.system", label: "db.system" }, { value: "db.name", label: "db.name" }])) };
  bar({ source: "lab", attributes: { [own]: "include" } }, undefined, asked);
  const field = screen.getByRole("combobox", { name: "Attributes" });
  fireEvent.focus(field);
  fireEvent.change(field, { target: { value: "db" } });
  await screen.findByRole("option", { name: (name) => name.includes("db.name") });
  expect(screen.queryByRole("option", { name: (name) => name.includes("db.system") })).not.toBeInTheDocument();
});

describe("in a page that renders every change back", () => {
  function Page({ initial, changed }: { initial: SearchValues; changed: (value: SearchValues) => void }) {
    const [value, setValue] = useState(initial);
    return <QueryBar value={value} sources={[]} runs={[]} lookup={pageLookup} onError={() => {}} onChange={(next) => {
      const merged = { ...value, ...next };
      setValue(merged);
      changed(merged);
    }} />;
  }
  const named = ["db.system", "db.name"].map((name) => ({ value: name, label: name }));
  const pageLookup: TraceLookup = {
    offer: (filter) => ({ options: filter === "attributes" ? named : offers[filter] ?? [], loading: false, truncated: false }), open: () => {}, search: () => Promise.resolve([]),
  };

  it("does not bring back a cleared attribute when another is picked", async () => {
    const changed = vi.fn();
    render(<Page initial={{ source: "lab" }} changed={changed} />);
    choose("Attributes", "db.system");
    const field = await screen.findByRole("combobox", { name: "db.system" });
    fireEvent.click(within(field.closest<HTMLElement>('[data-filter-bar-item="attribute:db.system"]')!).getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(changed.mock.lastCall![0].attributes).toEqual({}));
    choose("Attributes", "db.name");
    await waitFor(() => expect(changed.mock.lastCall![0].attributes).toEqual({ "db.name": "include" }));
  });

  it("drops a removed row's unapplied edit instead of giving it to the next row", async () => {
    const changed = vi.fn();
    render(<Page initial={{ source: "lab", and: [{}, { statuses: { error: "include" } }] }} changed={changed} />);
    fireEvent.focus(within(screen.getByRole("group", { name: "And span 2" })).getByRole("combobox", { name: "Service" }));
    fireEvent.click(screen.getByRole("option", { name: (name) => name.includes("web") }));
    fireEvent.click(screen.getByRole("button", { name: "Remove span 2" }));
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(changed.mock.lastCall![0].and).toEqual([{ statuses: { error: "include" } }]);
  });
});
