import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ClickyTable } from "./Clicky";

// A ClickyColumn with kind:"timestamp" used to always get a custom `render`
// (ClickyNodeRenderer on the raw ClickyNode), which permanently shadowed
// DataTable's own `applyKindDefaults` timestamp renderer (DataTable.tsx:4008)
// — the column never got the adaptive relative/short/iso format or the
// full-ISO hover tooltip DataTable's <Timestamp> component supplies. The fix
// feeds the column's accessor the raw scalar (filterValue, falling back to
// plain/text) instead of the ClickyNode, so DataTable's default kicks in.
describe("ClickyTable timestamp column", () => {
  // "name" is explicitly unsortable so ClickyTable's "first sortable column"
  // default-sort picks "time" — the column under test — rather than "name".
  const columns = [
    { name: "name", label: "Name", sortable: false },
    { name: "time", label: "Time", kind: "timestamp" as const, sortable: true },
  ];

  it("renders through DataTable's own Timestamp component, not a raw ISO string", () => {
    render(
      <ClickyTable
        columns={columns}
        rows={[
          {
            cells: {
              name: { kind: "text", text: "first", plain: "first" },
              time: {
                kind: "text",
                text: "2026-09-10T06:44:53.930Z",
                plain: "2026-09-10T06:44:53.930Z",
                filterValue: "2026-09-10T06:44:53.930Z",
              },
            },
          },
        ]}
      />,
    );

    // DataTable's <Timestamp> carries the full ISO instant as a title
    // attribute (showTitleOnHover) — the one behavior a plain ClickyNode
    // <span> never reproduces, so it is the signal the default kicked in.
    const cell = screen
      .getByText("first")
      .closest("tr")
      ?.querySelector("td:nth-child(2)");
    expect(cell).not.toBeNull();
    const titled = cell!.querySelector("[title]");
    expect(titled).not.toBeNull();
    expect(titled!.getAttribute("title")).toContain("2026-09-10");
  });

  it("sorts by the parsed timestamp, not by the formatted display text", () => {
    render(
      <ClickyTable
        columns={columns}
        rows={[
          {
            cells: {
              name: { kind: "text", text: "later", plain: "later" },
              time: {
                kind: "text",
                text: "later",
                plain: "later",
                filterValue: "2026-09-10T08:00:00.000Z",
              },
            },
          },
          {
            cells: {
              name: { kind: "text", text: "earlier", plain: "earlier" },
              time: {
                kind: "text",
                text: "earlier",
                plain: "earlier",
                filterValue: "2026-09-10T06:00:00.000Z",
              },
            },
          },
        ]}
      />,
    );

    // ClickyTable picks the first sortable column as the default ascending
    // sort — "time" here — so rows should come back earliest-first even
    // though "later"'s row was listed first in the input.
    const names = screen.getAllByRole("row").slice(1).map((row) => row.textContent);
    expect(names[0]).toContain("earlier");
    expect(names[1]).toContain("later");
  });

  // A profile over a JSON source (OpenSearch/Jaeger) carries the epoch as a
  // string — 64-bit integers do not survive a JSON number — and the server
  // keeps that raw text as the cell's filterValue next to its own rendering.
  // The column used to blank out because a digit string was not a date.
  it.each([
    ["milliseconds", "1776740399379"],
    ["microseconds", "1776740399379106"],
  ])("renders a string-encoded epoch in %s as its instant, not a dash", (_unit, epoch) => {
    render(
      <ClickyTable
        columns={columns}
        rows={[
          {
            cells: {
              name: { kind: "text", text: "span", plain: "span" },
              time: { kind: "text", text: "2026-04-21 05:59:59", plain: "2026-04-21 05:59:59", filterValue: epoch },
            },
          },
        ]}
      />,
    );

    const cell = screen.getByText("span").closest("tr")?.querySelector("td:nth-child(2)");
    expect(cell?.textContent).not.toBe("—");
    expect(cell?.querySelector("[title]")?.getAttribute("title")).toBe("2026-04-21T02:59:59.379Z");
  });

  // Recent instants close together are exactly what the adaptive format turns
  // into "24s ago". A datetime column shows the timestamp itself; how long ago
  // it was is the separate "age" type.
  describe("datetime vs age", () => {
    const instant = new Date(Date.now() - 24_000).toISOString();
    const renderTyped = (column: { type?: string; kind?: "timestamp" }) =>
      render(
        <ClickyTable
          columns={[
            { name: "name", label: "Name", sortable: false },
            { name: "time", label: "Time", sortable: true, ...column },
          ]}
          rows={[
            {
              cells: {
                name: { kind: "text", text: "span", plain: "span" },
                time: { kind: "text", text: instant, plain: instant, filterValue: instant },
              },
            },
          ]}
        />,
      );
    const timeCell = () => screen.getByText("span").closest("tr")?.querySelector("td:nth-child(2)");

    it("shows a recent datetime as its timestamp, not as an age", () => {
      renderTyped({ type: "datetime", kind: "timestamp" });
      expect(timeCell()?.textContent).not.toMatch(/ago/);
      expect(timeCell()?.querySelector("[title]")?.getAttribute("title")).toBe(instant);
    });

    it.each([
      ["with the timestamp role", { type: "age", kind: "timestamp" as const }],
      ["without a role", { type: "age" }],
    ])("shows an age column %s as how long ago it was", (_label, column) => {
      renderTyped(column);
      expect(timeCell()?.textContent).toMatch(/ago/);
      expect(timeCell()?.querySelector("[title]")?.getAttribute("title")).toBe(instant);
    });
  });
});
