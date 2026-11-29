import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JsonPathSampleRowsContext } from "../query/jsonPathSample";
import { ProfileFieldFilterPreview, ProfileFieldPreview } from "./profileFieldPreview";
import type { ProfileColumn } from "../wizard/profileWizardModel";

function withRows(rows: unknown[], element: ReactElement) {
  return (
    <JsonPathSampleRowsContext.Provider value={rows}>
      {element}
    </JsonPathSampleRowsContext.Provider>
  );
}

function renderPreview(field: ProfileColumn, rows: unknown[]) {
  render(withRows(rows, <ProfileFieldPreview field={field} columns={1} />));
}

function renderFilterPreview(field: ProfileColumn, rows: unknown[]) {
  render(withRows(rows, <ProfileFieldFilterPreview field={field} />));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ProfileFieldPreview", () => {
  it("asks for a sample instead of inventing a value when nothing has been sampled", () => {
    renderPreview({ name: "duration", type: "duration" }, []);

    expect(
      screen.getByText("Run a sample to preview this field."),
    ).toBeInTheDocument();
  });

  it("names the field and why the sample has no value for it", () => {
    renderPreview({ name: "duration", type: "duration" }, [{ other: 1 }]);

    expect(
      screen.getByText(
        "The sample has no value for duration: the path duration matched nothing in 1 sampled row.",
      ),
    ).toBeInTheDocument();
  });

  it("tells the author to add an unwrap rule when the source runs into a key/value list", () => {
    renderPreview(
      { name: "host", source: "process.tags.host.name", type: "string" },
      [{ process: { tags: [{ key: "host.name", value: "cycle-0" }] } }],
    );

    expect(
      screen.getByText(/process\.tags is a list of \{key, value\} entries.*Add an unwrap rule for process\.tags/),
    ).toBeInTheDocument();
  });

  it("shows the sampled value, read through a dotted key inside an unwrapped object", () => {
    renderPreview(
      { name: "host", source: "process.tags.host.name", type: "string" },
      [{ process: { tags: { "host.name": "cycle-0" } } }],
    );

    const section = screen.getByRole("region", { name: "Preview" });
    expect(within(section).getByText("cycle-0")).toBeInTheDocument();
  });

  it("shows an object value as JSON", () => {
    renderPreview({ name: "tags", type: "json" }, [{ tags: { a: 1 } }]);

    expect(screen.getByRole("region", { name: "Preview" })).toHaveTextContent('{"a":1}');
  });

  it("leaves the filter control to the filter section", () => {
    renderPreview({ name: "duration", type: "number" }, [{ duration: 1500 }]);

    expect(screen.queryByRole("group", { name: "Filter preview" })).not.toBeInTheDocument();
  });
});

describe("ProfileFieldFilterPreview", () => {
  it("previews the filter for a source read through a dotted key inside an unwrapped object", () => {
    renderFilterPreview(
      { name: "host", label: "Host", source: "process.tags.host.name", type: "string" },
      [{ process: { tags: { "host.name": "cycle-0" } } }],
    );

    const filter = screen.getByRole("group", { name: "Filter preview" });
    fireEvent.focus(within(filter).getByRole("combobox", { name: "Host" }));
    expect(document.querySelector('[data-filter-option="cycle-0"]')).not.toBeNull();
  });

  it("previews only the filter: the per-type cells live in the Data type dropdown", () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    renderFilterPreview({ name: "duration", type: "number" }, [{ duration: 1500 }]);

    expect(
      screen.queryByRole("list", { name: "Table cell by data type" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Filter preview" })).toBeInTheDocument();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("shows the field's own filter control for the inferred kind", () => {
    renderFilterPreview({ name: "duration", label: "Duration", type: "number" }, [
      { duration: 1500 },
      { duration: 20 },
    ]);

    const filter = screen.getByRole("group", { name: "Filter preview" });
    expect(within(filter).getByText("Duration")).toBeInTheDocument();
    expect(within(filter).getByText("Numeric range")).toBeInTheDocument();
  });

  it("offers the distinct sampled values as options for a value-list filter", () => {
    renderFilterPreview({ name: "level", label: "Level", type: "string" }, [
      { level: "info" },
      { level: "error" },
      { level: "info" },
    ]);

    const filter = screen.getByRole("group", { name: "Filter preview" });
    fireEvent.focus(within(filter).getByRole("combobox", { name: "Level" }));
    expect(
      document.querySelector('[data-filter-option="info"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[data-filter-option="error"]'),
    ).not.toBeNull();
  });

  it("offers the listed values, not the sampled ones, for a static list", () => {
    renderFilterPreview(
      { name: "level", label: "Level", type: "string", filter: { options: ["warn"] } },
      [{ level: "info" }],
    );

    const filter = screen.getByRole("group", { name: "Filter preview" });
    fireEvent.focus(within(filter).getByRole("combobox", { name: "Level" }));
    expect(document.querySelector('[data-filter-option="warn"]')).not.toBeNull();
    expect(document.querySelector('[data-filter-option="info"]')).toBeNull();
  });

  it("is absent when filtering is off", () => {
    renderFilterPreview(
      { name: "level", type: "string", filter: { disabled: true } },
      [{ level: "info" }],
    );

    expect(screen.queryByRole("group", { name: "Filter preview" })).not.toBeInTheDocument();
  });

  it("is absent until there is a sampled value to build it from", () => {
    renderFilterPreview({ name: "level", type: "string" }, []);
    expect(screen.queryByRole("group", { name: "Filter preview" })).not.toBeInTheDocument();
    cleanup();
    renderFilterPreview({ name: "level", type: "string" }, [{ other: 1 }]);
    expect(screen.queryByRole("group", { name: "Filter preview" })).not.toBeInTheDocument();
  });
});
