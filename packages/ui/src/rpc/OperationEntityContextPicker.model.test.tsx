import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { ClickyRow } from "../data/Clicky";
import {
  ALL_CONTEXT_SCOPE,
  contextPaletteGroups,
  cycleContextScope,
  entityContextItemID,
  parseContextScope,
  type ContextPaletteSource,
} from "./OperationEntityContextPicker.model";

const text = (plain: string) => ({ kind: "text" as const, plain, text: plain });

const row = (id: string, name: string, status: string, owner: string): ClickyRow => ({
  cells: { id: text(id), name: text(name), status: text(status), owner: text(owner) },
});

const widgets = { key: "widgets", entity: "widget", title: "Widgets" };

const widgetSource = (overrides: Partial<Extract<ContextPaletteSource, { kind: "surface" }>> = {}): ContextPaletteSource => ({
  kind: "surface",
  key: "widgets",
  label: "Widgets",
  match: "client",
  surface: widgets,
  rows: [
    row("w-1", "Quarterly close", "pending", "Finance"),
    row("w-2", "Year-end pack", "ready", "Reporting"),
  ],
  ...overrides,
});

const input = (sources: ContextPaletteSource[], overrides = {}) => ({
  sources,
  query: "",
  attachedIds: new Set<string>(),
  onSelect: vi.fn(),
  onBrowse: vi.fn(),
  ...overrides,
});

describe("contextPaletteGroups", () => {
  it("maps a surface row to an item with fields as description and id plus fields as keywords", () => {
    const [group] = contextPaletteGroups(input([widgetSource()]));

    expect(group).toMatchObject({ id: "source:widgets", heading: "Widgets" });
    expect(group?.items[0]).toMatchObject({
      id: entityContextItemID("widgets", "w-1"),
      label: "Quarterly close",
      description: "pending · Finance",
      keywords: ["w-1", "pending", "Finance"],
    });
  });

  it("matches client-side sources on label, description and keywords and ranks label hits first", () => {
    const sources = [
      widgetSource({
        rows: [
          row("w-1", "Quarterly close", "pending", "Finance"),
          row("w-2", "Year-end pack", "ready", "Reporting"),
          row("w-3", "Pack audit", "ready", "Audit"),
        ],
      }),
    ];

    const byLabel = contextPaletteGroups(input(sources, { query: "pack" }))[0]!;
    expect(byLabel.items.map((item) => item.label)).toEqual(["Pack audit", "Year-end pack"]);

    const byKeyword = contextPaletteGroups(input(sources, { query: "w-1" }))[0]!;
    expect(byKeyword.items.map((item) => item.label)).toEqual(["Quarterly close"]);
  });

  it("passes server-matched rows through untouched, whatever the query", () => {
    const [group] = contextPaletteGroups(
      input([widgetSource({ match: "server" })], { query: "does-not-appear" }),
    );
    expect(group?.items).toHaveLength(2);
  });

  it("omits a group with nothing to show", () => {
    expect(contextPaletteGroups(input([widgetSource()], { query: "zzz" }))).toEqual([]);
  });

  it("disables an attached row with an Attached badge", () => {
    const attached = new Set([entityContextItemID("widgets", "w-1")]);
    const [group] = contextPaletteGroups(input([widgetSource()], { attachedIds: attached }));

    expect(group?.items[0]?.disabled).toBe(true);
    expect(group?.items[1]?.disabled).toBeUndefined();
    render(<>{group?.items[0]?.trailing}</>);
    expect(screen.getByText("Attached")).toBeInTheDocument();
  });

  it("calls onSelect with the source and the original row", () => {
    const onSelect = vi.fn();
    const [group] = contextPaletteGroups(input([widgetSource()], { onSelect }));
    group?.items[1]?.onSelect?.({ item: group.items[1], query: "", close: vi.fn() });

    expect(onSelect).toHaveBeenCalledWith({
      kind: "surface",
      sourceKey: "widgets",
      row: expect.objectContaining({ cells: expect.objectContaining({ id: text("w-2") }) }),
    });
  });

  it("caps each group at the limit under All and leaves scoped groups uncapped", () => {
    const rows = Array.from({ length: 12 }, (_, i) => row(`w-${i}`, `Widget ${i}`, "ready", "Ops"));
    const sources = [widgetSource({ rows })];

    expect(contextPaletteGroups(input(sources, { limit: 8 }))[0]?.limit).toBe(8);
    expect(contextPaletteGroups(input(sources))[0]?.limit).toBeUndefined();
  });

  it("keeps the previous rows and trails a loading row while a source is refetching", () => {
    const [group] = contextPaletteGroups(input([widgetSource({ loading: true })]));

    expect(group?.items.map((item) => [item.label, item.disabled])).toEqual([
      ["Quarterly close", undefined],
      ["Year-end pack", undefined],
      ["Loading Widgets…", true],
    ]);
  });

  it("surfaces a source error as a disabled row in its own group", () => {
    const [group] = contextPaletteGroups(
      input([widgetSource({ rows: [], error: "list failed: 500" })]),
    );

    expect(group?.items).toEqual([
      expect.objectContaining({ label: "Widgets failed to load: list failed: 500", disabled: true }),
    ]);
  });

  it("maps extra source items as-is, namespaced by source key, and reports the item on select", () => {
    const onSelect = vi.fn();
    const pr = { id: "pr:acme/api#7", type: "pull-request", label: "Fix retries", fields: { repo: "acme/api" } };
    const [group] = contextPaletteGroups(
      input([{ kind: "extra", key: "prs", label: "Pull requests", match: "server", items: [pr] }], {
        onSelect,
        attachedIds: new Set([pr.id]),
      }),
    );

    expect(group?.items[0]).toMatchObject({
      id: "prs:pr:acme/api#7",
      label: "Fix retries",
      description: "acme/api",
      disabled: true,
    });
    group?.items[0]?.onSelect?.({ item: group.items[0], query: "", close: vi.fn() });
    expect(onSelect).toHaveBeenCalledWith({ kind: "extra", sourceKey: "prs", item: pr });
  });

  it("appends a browse row last when the source offers a table, even for a query that matches nothing", () => {
    const onBrowse = vi.fn();
    const [group] = contextPaletteGroups(
      input([widgetSource({ browse: true })], { query: "zzz", onBrowse }),
    );

    expect(group?.items).toHaveLength(1);
    expect(group?.items[0]).toMatchObject({ label: "Browse Widgets table…" });
    group?.items[0]?.onSelect?.({ item: group.items[0], query: "zzz", close: vi.fn() });
    expect(onBrowse).toHaveBeenCalledWith("widgets");
  });

  it("renders a row without a record id as a disabled placeholder instead of dropping it", () => {
    const [group] = contextPaletteGroups(
      input([widgetSource({ rows: [{ cells: { name: text("Orphan") } }] })]),
    );
    expect(group?.items[0]).toMatchObject({ label: "Orphan", disabled: true });
  });
});

describe("parseContextScope", () => {
  const scopes = [
    { key: "widgets", label: "Widgets" },
    { key: "prs", label: "Pull requests" },
    { key: "accounts", label: "Accounts" },
    { key: "alerts", label: "Alerts" },
  ];

  it.each([
    ["widgets:close", { scopeKey: "widgets", query: "close" }],
    ["WIDGETS: close", { scopeKey: "widgets", query: "close" }],
    ["pull:fix", { scopeKey: "prs", query: "fix" }],
    ["Pull requests:", { scopeKey: "prs", query: "" }],
    ["prs:", { scopeKey: "prs", query: "" }],
  ])("scopes %j", (typed, expected) => {
    expect(parseContextScope(typed, scopes)).toEqual(expected);
  });

  it.each([
    ["no colon", "plain query"],
    ["unknown prefix", "nope:thing"],
    ["ambiguous label prefix", "a:thing"],
    ["empty prefix", ":thing"],
  ])("leaves the query alone for %s", (_name, typed) => {
    expect(parseContextScope(typed, scopes)).toBeUndefined();
  });
});

describe("cycleContextScope", () => {
  const keys = ["widgets", "prs"];

  it.each([
    [ALL_CONTEXT_SCOPE, 1, "widgets"],
    ["widgets", 1, "prs"],
    ["prs", 1, ALL_CONTEXT_SCOPE],
    [ALL_CONTEXT_SCOPE, -1, "prs"],
    ["widgets", -1, ALL_CONTEXT_SCOPE],
  ] as const)("from %j by %i lands on %j", (current, direction, expected) => {
    expect(cycleContextScope(keys, current, direction)).toBe(expected);
  });
});
