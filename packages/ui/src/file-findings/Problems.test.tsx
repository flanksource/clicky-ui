import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Problems } from "./Problems";
import type { Problem } from "./problem-model";

const CONFIG_ERROR: Problem = {
  severity: "warning",
  message: "Unknown key",
  source: "schema",
  location: { kind: "file", file: "config.yaml", line: 3, column: 5 },
};
const DOB_ERROR: Problem = {
  severity: "error",
  message: "Date of birth is in the future",
  source: "intake",
  rule: "dob",
  location: { kind: "jsonpath", jsonPath: "$.records[10].dob" },
};
const NAME_ERROR: Problem = {
  severity: "error",
  message: "Name is required",
  source: "intake",
  rule: "required",
  location: { kind: "jsonpath", jsonPath: "$.records[2].name" },
};
const GENERAL: Problem = { severity: "info", message: "Run was partial", source: "intake" };
const ALL = [CONFIG_ERROR, DOB_ERROR, GENERAL, NAME_ERROR];

const rows = (root: ParentNode = document) =>
  Array.from(root.querySelectorAll("[data-problem-row] > div > button"), (row) => ({
    message: row.getAttribute("title"),
    location: row.querySelector("[data-problem-ln]")?.textContent,
  }));

const openMenu = (index: number) => {
  fireEvent.click(screen.getAllByRole("button", { name: "Problem actions" })[index]!);
  return screen.getAllByRole("menuitem").map((item) => item.textContent);
};

describe("Problems", () => {
  it("lists file and JSONPath problems worst first, naming the file only when problems span documents", () => {
    render(<Problems problems={ALL} />);
    expect(rows()).toEqual([
      { message: "Name is required", location: "$.records[2].name" },
      { message: "Date of birth is in the future", location: "$.records[10].dob" },
      { message: "Unknown key", location: "config.yaml:3:5" },
      { message: "Run was partial", location: "" },
    ]);
  });

  it("groups by file and JSON document, and opens a document from its header", () => {
    const onOpenDocument = vi.fn();
    const inRecord: Problem = { ...NAME_ERROR, location: { kind: "jsonpath", jsonPath: "$.name", document: "record-7" } };
    render(<Problems problems={[CONFIG_ERROR, inRecord, GENERAL]} groupByDocument onOpenDocument={onOpenDocument} />);
    const groups = Array.from(document.querySelectorAll<HTMLElement>("[data-problem-document]"), (group) => ({
      document: group.dataset.problemDocument,
      rows: rows(group),
    }));
    fireEvent.click(screen.getByRole("button", { name: /record-7/ }));

    // Above the first header, so it cannot read as part of a document.
    expect({ groups, ungrouped: rows()[0], opened: onOpenDocument.mock.calls }).toEqual({
      groups: [
        { document: "config.yaml", rows: [{ message: "Unknown key", location: "3:5" }] },
        { document: "record-7", rows: [{ message: "Name is required", location: "$.name" }] },
      ],
      ungrouped: { message: "Run was partial", location: "" },
      opened: [[{ kind: "jsonpath", jsonPath: "$", document: "record-7" }]],
    });
  });

  it("offers to open a problem only when it has a location", () => {
    const onOpen = vi.fn();
    render(<Problems problems={[NAME_ERROR, GENERAL]} onOpen={onOpen} />);
    const located = openMenu(0);
    fireEvent.click(screen.getByRole("menuitem", { name: "Go to location" }));
    const unlocated = openMenu(1);

    expect({ located, unlocated, opened: onOpen.mock.calls }).toEqual({
      located: ["Go to location", "Copy description"],
      unlocated: ["Copy description"],
      opened: [[NAME_ERROR, NAME_ERROR.location]],
    });
  });

  it("shows the whole JSONPath and the host's detail when a problem is expanded", () => {
    render(<Problems problems={[DOB_ERROR]} renderDetail={(problem) => <p>value of {problem.rule}</p>} />);
    fireEvent.click(screen.getByRole("button", { name: /Date of birth/ }));
    expect({
      path: document.querySelector("[data-problem-json-path]")?.textContent,
      detail: screen.getByText("value of dob").textContent,
    }).toEqual({ path: "$.records[10].dob", detail: "value of dob" });
  });

  it("filters by severity on its own when the host does not control the filters", () => {
    render(<Problems problems={ALL} />);
    fireEvent.focus(screen.getByRole("combobox", { name: "Severity" }));
    fireEvent.click(document.querySelector('[data-filter-option="warning"] [data-tristate-region="include"]')!);
    expect(rows()).toEqual([{ message: "Unknown key", location: "config.yaml:3:5" }]);
  });

  it("keeps every filter changed before one Apply on a phone", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation(
      (query: string) =>
        ({ matches: /max-width/.test(query), media: query, addEventListener: () => {}, removeEventListener: () => {} }) as unknown as MediaQueryList,
    );
    // Of the same type as DOB_ERROR, so only both filters together leave that one.
    const dobWarning: Problem = { ...DOB_ERROR, severity: "warning", message: "Date of birth is long ago" };
    render(<Problems problems={[...ALL, dobWarning]} />);
    fireEvent.click(await screen.findByRole("button", { name: /Filters/ }));
    const dialog = screen.getByRole("dialog", { name: "Filters" });
    const include = (value: string) => {
      const region = document.querySelector(`[data-filter-option="${value}"] [data-tristate-region="include"]`);
      fireEvent.click(region!);
    };
    for (const [name, value] of [["Severity", "error"], ["Issue Type", "dob"]] as const) {
      const field = within(dialog).queryByRole("combobox", { name });
      if (field) fireEvent.focus(field);
      include(value);
    }
    fireEvent.click(within(dialog).getByRole("button", { name: "Apply" }));
    vi.restoreAllMocks();
    expect(document.querySelector("[data-problem-filters]")?.textContent).toContain("1 of 5 problems");
    expect(rows().map((row) => row.message)).toEqual(["Date of birth is in the future"]);
  });

  it("says there are no problems when given none", () => {
    render(<Problems problems={[]} />);
    expect(screen.getByText("No problems.")).toBeInTheDocument();
  });

  it("collapses to one line naming the worst problem, and expands to the whole list", () => {
    render(<Problems problems={ALL} collapsible title="Lint" />);
    const summary = screen.getByRole("button", { name: /^Lint/ });
    const state = () => ({
      expanded: summary.getAttribute("aria-expanded"),
      summary: summary.textContent,
      rows: rows().length,
    });
    const collapsed = state();
    fireEvent.click(summary);
    const open = state();
    fireEvent.click(summary);

    expect({ collapsed, open, again: state() }).toEqual({
      collapsed: { expanded: "false", summary: "Lint211Name is required$.records[2].name", rows: 0 },
      open: { expanded: "true", summary: "Lint211", rows: 4 },
      again: { expanded: "false", summary: "Lint211Name is required$.records[2].name", rows: 0 },
    });
  });

  it("can start expanded", () => {
    render(<Problems problems={ALL} collapsible defaultOpen />);
    expect(rows()).toHaveLength(4);
  });

  it("stays a single, unexpandable line when a collapsible list has no problems", () => {
    render(<Problems problems={[]} collapsible />);
    expect({ text: document.body.textContent, buttons: screen.queryAllByRole("button") }).toEqual({
      text: "ProblemsNo problems.",
      buttons: [],
    });
  });
});
