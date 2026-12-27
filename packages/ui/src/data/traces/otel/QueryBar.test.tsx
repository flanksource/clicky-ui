import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { FilterBar } from "../../../components";
import type { SearchValues } from "./api";
import type { FilterOffer, TraceLookup } from "./lookup";
import { useQueryBar } from "./QueryBar";

function QueryBar(props: Parameters<typeof useQueryBar>[0]) {
  const { spanRows, ...bar } = useQueryBar(props);
  return <><FilterBar {...bar} />{spanRows}</>;
}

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
  it("reads a number typed without a unit as milliseconds", () => {
    const onChange = bar({ source: "lab" });
    fireEvent.click(screen.getByRole("button", { name: /^Span duration/ }));
    const minimum = screen.getByRole("textbox", { name: "Span duration minimum" });
    fireEvent.change(minimum, { target: { value: "250" } });
    fireEvent.keyDown(minimum, { key: "Enter" });
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ minDuration: "250ms", maxDuration: undefined, offset: undefined });
  });

  it("searches at once when a quick pick is chosen", () => {
    const onChange = bar({ source: "lab", maxDuration: "10s" });
    fireEvent.click(screen.getByRole("button", { name: /^Span duration/ }));
    fireEvent.click(screen.getByRole("button", { name: "Span duration at least 1s" }));
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ minDuration: "1s", maxDuration: "10s", offset: undefined });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

const lastChange = async (onChange: ReturnType<typeof vi.fn>) => {
  await waitFor(() => expect(onChange).toHaveBeenCalled());
  return onChange.mock.calls.at(-1)![0];
};

const openAttributes = () => fireEvent.click(screen.getByRole("button", { name: "Attributes filter" }));
const openAttribute = (name: string) => {
  openAttributes();
  fireEvent.click(screen.getByRole("button", { name }));
};
const value = (option: string) => document.querySelector<HTMLButtonElement>(`[data-filter-option="${option}"]`)!;

describe("options", () => {
  it("are asked for when a filter opens, and not before", async () => {
    const asked = lookup();
    bar({ source: "lab", and: [{}] }, undefined, asked);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(asked.open).not.toHaveBeenCalled();
    fireEvent.focus(within(screen.getByRole("group", { name: "And span 2" })).getByRole("combobox", { name: "Service" }));
    await waitFor(() => expect(asked.open).toHaveBeenCalledExactlyOnceWith("services", 1));
  });

  it("ask for an attribute's values once it is opened in the menu", async () => {
    const asked = lookup();
    bar({ source: "lab" }, undefined, asked);
    openAttributes();
    await waitFor(() => expect(asked.open).toHaveBeenCalledExactlyOnceWith("attributes", 0));
    fireEvent.mouseEnter(screen.getByRole("button", { name: "db.system" }));
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(asked.open).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "db.system" }));
    await waitFor(() => expect(asked.open).toHaveBeenLastCalledWith("attribute:db.system", 0));
  });
});

describe("a further span", () => {
  it("is added empty", () => {
    const onChange = bar({ source: "lab", services: { api: "include" }, and: [{ statuses: { error: "include" } }] });
    fireEvent.click(screen.getByRole("button", { name: "More filters" }));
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

describe("the attributes menu", () => {
  it("lists the attributes alphabetically, after the chosen ones", () => {
    const names = ["otel.scope.name", "db.system", "host.name"].map((name) => ({ value: name, label: name }));
    bar({ source: "lab", attributes: { "http.method=GET": "include" } }, undefined, { ...lookup(), offer: (filter) => ({ options: filter === "attributes" ? names : [], loading: false, truncated: false }) });
    openAttributes();
    expect(screen.getAllByTitle(/^(otel|db|host|http)[a-z.]+$/).map((name) => name.title)).toEqual(["http.method", "db.system", "host.name", "otel.scope.name"]);
  });

  it("requires a value, keeping every other attribute", async () => {
    const onChange = bar({ source: "lab", attributes: { "http.method=GET": "exclude" } });
    openAttribute("db.system");
    fireEvent.click(value(own));
    expect(await lastChange(onChange)).toEqual({ attributes: { "http.method=GET": "exclude", [own]: "include" }, offset: undefined });
  });

  it("requires an attribute with any value", async () => {
    const onChange = bar({ source: "lab" });
    openAttribute("db.system");
    fireEvent.click(value("db.system"));
    expect(await lastChange(onChange)).toEqual({ attributes: { "db.system": "include" }, offset: undefined });
  });

  it("lists a chosen attribute the server does not offer", () => {
    bar({ source: "lab", attributes: { "http.method=GET": "include" } });
    openAttributes();
    expect(screen.getByRole("button", { name: /^http\.method/ })).toHaveTextContent("1");
  });

  it.each([
    ["an attribute", "Search Attributes", "team=core", "team=core"],
    ["a value", "Search db.system values", "ora*", "db.system=ora*"],
  ])("takes %s as typed", async (_, box, text, expr) => {
    const onChange = bar({ source: "lab" });
    openAttribute("db.system");
    fireEvent.change(screen.getByRole("searchbox", { name: box }), { target: { value: text } });
    fireEvent.click(screen.getByRole("button", { name: `Use “${text}”` }));
    expect(await lastChange(onChange)).toEqual({ attributes: { [expr]: "include" }, offset: undefined });
  });

  it("adds what typing finds", async () => {
    const search = vi.fn(() => Promise.resolve([{ value: "db.name", label: "db.name" }]));
    bar({ source: "lab" }, undefined, { ...lookup(), search });
    openAttributes();
    fireEvent.change(screen.getByRole("searchbox", { name: "Search Attributes" }), { target: { value: "db.n" } });
    expect(await screen.findByRole("button", { name: "db.name" })).toBeInTheDocument();
    expect(search).toHaveBeenCalledExactlyOnceWith("attributes", 0, "db.n");
  });
});

describe("a pinned attribute", () => {
  it("cannot be toggled off or cleared", () => {
    bar({ source: "lab", attributes: { [pin]: "include" } }, { attributes: { [pin]: "include" } });
    openAttribute("oipa.plan.guid 1");
    expect(value(pin)).toBeDisabled();
    expect([screen.getByRole("button", { name: "Clear" }), screen.getByRole("button", { name: "Clear all" })].every(button => (button as HTMLButtonElement).disabled)).toBe(true);
  });

  it("is kept in the attributes whenever another one is chosen", async () => {
    const onChange = bar({ source: "lab", attributes: { [pin]: "include" } }, { attributes: { [pin]: "include" } });
    openAttribute("db.system");
    fireEvent.click(value(own));
    expect(await lastChange(onChange)).toEqual({ attributes: { [pin]: "include", [own]: "include" }, offset: undefined });
  });

  it("is not locked when the page pins nothing", () => {
    bar({ source: "lab", attributes: { [pin]: "include" } });
    openAttribute("oipa.plan.guid 1");
    expect(value(pin)).toBeEnabled();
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
    render(<Page initial={{ source: "lab", attributes: { "db.system": "include" } }} changed={changed} />);
    openAttributes();
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    await waitFor(() => expect(changed.mock.lastCall![0].attributes).toEqual({}));
    fireEvent.click(screen.getByRole("button", { name: "db.name" }));
    fireEvent.click(value("db.name"));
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
