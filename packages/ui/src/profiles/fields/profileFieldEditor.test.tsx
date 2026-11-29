import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { SOURCE_PANE } from "../../test/expression-playground.test-utils";
import { JsonPathSampleRowsContext } from "../query/jsonPathSample";
import type { ProfileColumn } from "../wizard/profileWizardModel";
import { ProfileFieldEditorForm } from "./profileFieldEditor";
import { PROFILE_FIELD_TYPES } from "./profileFieldTypes";
import {
  profileFilterKindOptions,
  profileTypeOptions,
} from "./profileFieldIcons";

// The Test button opens the expression playground, whose Monaco editors cannot
// run in jsdom.
vi.mock("monaco-editor", async () => (await import("../../test/expression-playground.test-utils")).monacoEditorStub);
vi.mock("../../monaco/MonacoEditor", async () => (await import("../../test/expression-playground.test-utils")).fakeMonacoEditorModule);

describe("ProfileFieldEditorForm CEL examples", () => {
  it("offers field-aware expressions and applies the selected example", () => {
    const onChange = vi.fn();
    render(
      <ProfileFieldEditorForm
        field={{ name: "duration_ms", type: "number", cel: "row.duration_ms" }}
        columns={1}
        onChange={onChange}
      />,
    );

    const examples = screen.getByRole("combobox", { name: "CEL examples" });

    expect(
      screen.getByRole("option", { name: "Read duration_ms" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Default duration_ms when missing" }),
    ).toBeInTheDocument();

    fireEvent.change(examples, {
      target: { value: "row.duration_ms / 1000.0" },
    });

    expect(onChange).toHaveBeenCalledWith({ cel: "row.duration_ms / 1000.0" });
  });

  it("uses bracket notation for field names that are not CEL identifiers", () => {
    const onChange = vi.fn();
    render(
      <ProfileFieldEditorForm
        field={{ name: "http.status-code", cel: "row" }}
        columns={1}
        onChange={onChange}
      />,
    );

    // Double-quoted, so the header, the browsed paths and the dialog's own
    // examples all quote a key the same way — and so escaping goes through
    // JSON.stringify rather than a hand-rolled replace that misses newlines.
    const examples = screen.getByRole("combobox", { name: "CEL examples" });
    fireEvent.change(examples, {
      target: { value: 'row["http.status-code"]' },
    });

    expect(onChange).toHaveBeenCalledWith({ cel: 'row["http.status-code"]' });

    fireEvent.change(examples, {
      target: {
        value: '"http.status-code" in row ? row["http.status-code"] : ""',
      },
    });

    expect(onChange).toHaveBeenLastCalledWith({
      cel: '"http.status-code" in row ? row["http.status-code"] : ""',
    });
  });
});

describe("ProfileFieldEditorForm enum controls", () => {
  it("fills both editor columns instead of capping controls inside their tracks", () => {
    render(
      <ProfileFieldEditorForm
        field={{ name: "duration_ms", type: "number" }}
        onChange={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("textbox", { name: "Name" }).closest("label"),
    ).toHaveClass("w-full");
    expect(
      screen.getByRole("combobox", { name: "Data type" }).closest("label"),
    ).toHaveClass("w-full");
  });

  it("offers each enum as a combobox that clears back to the inferred value", () => {
    const onChange = vi.fn();
    render(
      <ProfileFieldEditorForm
        field={{ name: "duration_ms", type: "number" }}
        columns={1}
        onChange={onChange}
      />,
    );

    for (const name of ["Data type", "Role", "Format", "Unit"]) {
      expect(screen.getByRole("combobox", { name })).toBeInTheDocument();
    }

    fireEvent.focus(screen.getByRole("combobox", { name: "Data type" }));
    fireEvent.mouseDown(screen.getByRole("option", { name: "duration" }));
    expect(onChange).toHaveBeenLastCalledWith({ type: "duration" });
  });

  it("types a field as datetime when the timestamp role is chosen", () => {
    // The timestamp role names the column the table's date-range control reads.
    // Leaving the type behind renders the cell as whatever it was — a raw
    // string — under a header the table treats as time.
    const onChange = vi.fn();
    render(
      <ProfileFieldEditorForm
        field={{ name: "created_at" }}
        columns={1}
        onChange={onChange}
      />,
    );

    fireEvent.focus(screen.getByRole("combobox", { name: "Role" }));
    fireEvent.mouseDown(screen.getByRole("option", { name: "Timestamp" }));
    expect(onChange).toHaveBeenLastCalledWith({
      kind: "timestamp",
      type: "datetime",
    });
  });

  it("leaves the type alone for the roles that only say how a cell renders", () => {
    const onChange = vi.fn();
    render(
      <ProfileFieldEditorForm
        field={{ name: "level", type: "string" }}
        columns={1}
        onChange={onChange}
      />,
    );

    fireEvent.focus(screen.getByRole("combobox", { name: "Role" }));
    fireEvent.mouseDown(screen.getByRole("option", { name: "Status" }));
    expect(onChange).toHaveBeenLastCalledWith({ kind: "status" });
  });

  it("gives every declared type and filter kind a glyph, so no option renders bare", () => {
    expect(
      profileTypeOptions
        .filter((option) => !option.icon)
        .map((option) => option.value),
    ).toEqual([]);
    expect(profileTypeOptions.map((option) => option.value)).toEqual([
      ...PROFILE_FIELD_TYPES,
    ]);
    expect(
      profileFilterKindOptions
        .filter((option) => !option.icon)
        .map((option) => option.value),
    ).toEqual([]);
  });
});

describe("ProfileFieldEditorForm CEL editor", () => {
  it("offers the expression playground beside the field, not only on schema-rendered forms", async () => {
    const onChange = vi.fn();
    render(
      // The dialog evaluates through react-query, as every sampling surface in
      // the editor does; the route mounts inside the host's provider.
      <QueryClientProvider
        client={
          new QueryClient({ defaultOptions: { queries: { retry: false } } })
        }
      >
        <ProfileFieldEditorForm
          field={{ name: "duration_ms", type: "number", cel: "row.duration_ms" }}
          columns={1}
          onChange={onChange}
        />
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Test" }));

    // The dialog names the column it is testing and the scope it runs in, and
    // is the full playground on the column's expression rather than just a
    // second copy of the input.
    expect(screen.getByText("Expression — duration_ms")).toBeInTheDocument();
    expect(screen.getByText("Row scope")).toBeInTheDocument();
    // The playground is a lazy chunk, so its first load is slower than a render.
    expect((await screen.findByLabelText<HTMLTextAreaElement>(SOURCE_PANE, {}, { timeout: 10_000 })).value).toBe(
      "row.duration_ms",
    );
    expect(screen.getByRole("tab", { name: "Object graph" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply" })).toBeInTheDocument();
  });
});

describe("ProfileFieldEditorForm filter segments", () => {
  const renderSegments = (
    field: Parameters<typeof ProfileFieldEditorForm>[0]["field"],
  ) => {
    const onChange = vi.fn();
    const rendered = render(
      <ProfileFieldEditorForm field={field} columns={1} onChange={onChange} />,
    );
    return {
      onChange,
      rerender: (next: typeof field) =>
        rendered.rerender(
          <ProfileFieldEditorForm
            field={next}
            columns={1}
            onChange={onChange}
          />,
        ),
    };
  };

  // Identity first (what the value is called and where it comes from), then
  // whether it is shown at all, then how it is displayed, then how it is
  // filtered, and last the options of the chosen filter type. The preview sits
  // with the value it previews.
  it("orders the editor: name, value source, preview, hidden, display options, filter type, then that type's options", () => {
    renderSegments({ name: "message", type: "string" });

    const landmarks = [
      screen.getByRole("textbox", { name: "Name" }),
      screen.getByRole("radiogroup", { name: "Value source" }),
      screen.getByRole("region", { name: "Preview" }),
      screen.getByRole("checkbox", { name: "Hide this field in the default table" }),
      screen.getByRole("textbox", { name: "Display label" }),
      screen.getByRole("spinbutton", { name: "Max width (characters)" }),
      screen.getByRole("radiogroup", { name: "Filter type" }),
      screen.getByRole("radiogroup", { name: "Values from" }),
      screen.getByRole("spinbutton", { name: "Values offered" }),
      screen.getByRole("checkbox", { name: "Allow several values at once" }),
    ];
    landmarks.slice(1).forEach((landmark, index) => {
      expect(
        landmarks[index]!.compareDocumentPosition(landmark) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).not.toBe(0);
    });
    expect(
      screen.getByText("Run a sample to preview this field."),
    ).toBeInTheDocument();
  });

  // The preview of the filter control closes the filtering block, below the
  // options that shape it; the Preview beside the value only shows the value.
  it.each([
    ["a lookup", { name: "message", type: "string" }, { role: "spinbutton", name: "Values offered" }],
    ["a static list", { name: "message", type: "string", filter: { options: ["a", "b"] } }, { role: "textbox", name: "Values" }],
  ] as const)("puts the filter preview after the filter type and its options for %s", (_label, field, options) => {
    render(
      <JsonPathSampleRowsContext.Provider value={[{ message: "a" }]}>
        <ProfileFieldEditorForm field={field as ProfileColumn} columns={1} onChange={vi.fn()} />
      </JsonPathSampleRowsContext.Provider>,
    );

    const landmarks = [
      screen.getByRole("radiogroup", { name: "Filter type" }),
      screen.getByRole("radiogroup", { name: "Values from" }),
      screen.getByRole(options.role, { name: options.name }),
      screen.getByRole("checkbox", { name: "Allow several values at once" }),
      screen.getByRole("group", { name: "Filter preview" }),
    ];
    landmarks.slice(1).forEach((landmark, index) => {
      expect(
        landmarks[index]!.compareDocumentPosition(landmark) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).not.toBe(0);
    });
    // The value preview stays up beside the value source, away from the filter.
    const preview = screen.getByRole("region", { name: "Preview" });
    expect(preview.contains(screen.getByRole("group", { name: "Filter preview" }))).toBe(false);
    expect(
      preview.compareDocumentPosition(screen.getByRole("radiogroup", { name: "Filter type" })) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
  });

  // A hidden column is left out of the rendered table and offers no filter, so
  // how it would be labelled, formatted, sized or filtered never applies. What
  // it is and where its value comes from still do: later CEL reads it.
  it("shows only the options that apply to a hidden field", () => {
    renderSegments({ name: "message", type: "string", hidden: true });

    for (const kept of [
      screen.queryByRole("textbox", { name: "Name" }),
      screen.queryByRole("radiogroup", { name: "Value source" }),
      screen.queryByRole("region", { name: "Preview" }),
      screen.queryByRole("checkbox", { name: "Hide this field in the default table" }),
      screen.queryByRole("combobox", { name: "Data type" }),
    ]) {
      expect(kept).toBeInTheDocument();
    }
    for (const dropped of [
      screen.queryByRole("textbox", { name: "Display label" }),
      screen.queryByRole("combobox", { name: "Role" }),
      screen.queryByRole("combobox", { name: "Format" }),
      screen.queryByRole("combobox", { name: "Unit" }),
      screen.queryByRole("spinbutton", { name: "Max width (characters)" }),
      screen.queryByRole("radiogroup", { name: "Filter type" }),
    ]) {
      expect(dropped).not.toBeInTheDocument();
    }
  });

  it("offers no filter preview when filtering is off", () => {
    render(
      <JsonPathSampleRowsContext.Provider value={[{ message: "a" }]}>
        <ProfileFieldEditorForm
          field={{ name: "message", type: "string", filter: { disabled: true } }}
          columns={1}
          onChange={vi.fn()}
        />
      </JsonPathSampleRowsContext.Provider>,
    );

    expect(screen.queryByRole("group", { name: "Filter preview" })).not.toBeInTheDocument();
  });

  it("offers icon segments for auto, off and every concrete filter kind", () => {
    renderSegments({ name: "message", type: "string" });

    for (const name of [
      "Auto",
      "Off",
      "Value list",
      "Pattern list",
      "Exact match",
      "Text search",
      "Numeric range",
      "Duration range",
      "Date range",
      "Date & time range",
      "Boolean",
    ]) {
      expect(screen.getByRole("radio", { name })).toBeInTheDocument();
    }
  });

  it("changes type directly and shows only applicable options", () => {
    const { onChange, rerender } = renderSegments({
      name: "message",
      type: "string",
    });

    fireEvent.click(screen.getByRole("radio", { name: "Text search" }));
    expect(onChange).toHaveBeenLastCalledWith({ filter: { kind: "text" } });
    rerender({ name: "message", type: "string", filter: { kind: "text" } });
    expect(
      screen.queryByRole("textbox", { name: "Values" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("spinbutton", { name: "Values offered" }),
    ).not.toBeInTheDocument();
  });

  it("keeps a value list's values, lookup and multi when it becomes a pattern list", () => {
    const { onChange, rerender } = renderSegments({
      name: "db",
      type: "string",
      filter: { kind: "terms", options: ["api*"], limit: 12, multi: true },
    });

    fireEvent.click(screen.getByRole("radio", { name: "Pattern list" }));
    expect(onChange).toHaveBeenLastCalledWith({
      filter: { kind: "match", options: ["api*"], limit: 12, multi: true },
    });
    rerender({ name: "db", type: "string", filter: { kind: "match" } });
    expect(
      screen.getByRole("spinbutton", { name: "Values offered" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Allow several values at once" }),
    ).toBeInTheDocument();
  });

  it("disables in one click while retaining the prior filter configuration", () => {
    const { onChange } = renderSegments({
      name: "tenant",
      type: "string",
      filter: { kind: "terms", limit: 12 },
    });

    fireEvent.click(screen.getByRole("radio", { name: "Off" }));
    expect(onChange).toHaveBeenLastCalledWith({
      filter: { kind: "terms", limit: 12, disabled: true },
    });
  });

  // The filter type is the shared segmented control, so its selected segment
  // carries the same high-contrast fill as every other segmented choice.
  it("marks the selected filter type with the shared segmented control's fill", () => {
    renderSegments({ name: "startTimeMillis", type: "datetime", filter: { kind: "time" } });

    const selected = screen.getByRole("radio", { name: "Date & time range" });
    expect(selected).toHaveAttribute("aria-checked", "true");
    expect(selected).toHaveClass("bg-primary", "text-primary-foreground");
    expect(screen.getByRole("radio", { name: "Auto" })).toHaveAttribute("aria-checked", "false");
  });
});

describe("ProfileFieldEditorForm filter values source", () => {
  type Field = ProfileColumn;
  const renderValues = (field: Field) => {
    const onChange = vi.fn();
    const rendered = render(
      <ProfileFieldEditorForm field={field} columns={1} onChange={onChange} />,
    );
    return {
      onChange,
      rerender: (next: Field) =>
        rendered.rerender(
          <ProfileFieldEditorForm field={next} columns={1} onChange={onChange} />,
        ),
    };
  };
  const mode = () => screen.getByRole("radiogroup", { name: "Values from" });
  const selected = () =>
    within(mode())
      .getAllByRole("radio")
      .filter((radio) => radio.getAttribute("aria-checked") === "true")
      .map((radio) => radio.getAttribute("title"));

  it("offers Lookup and Static list, with Lookup chosen and only its limit shown for a field that lists nothing", () => {
    renderValues({ name: "tenant", type: "string" });

    expect(within(mode()).getAllByRole("radio").map((radio) => radio.getAttribute("title"))).toEqual([
      "Lookup",
      "Static list",
    ]);
    expect(selected()).toEqual(["Lookup"]);
    expect(screen.getByRole("spinbutton", { name: "Values offered" })).toBeEnabled();
    expect(screen.queryByRole("textbox", { name: "Values" })).not.toBeInTheDocument();
    expect(screen.queryByText("Values are listed above")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Look values up from the data" })).not.toBeInTheDocument();
  });

  it("chooses Static list and shows only the values input for a field that lists values", () => {
    renderValues({ name: "tenant", type: "string", filter: { options: ["prod", "dev"] } });

    expect(selected()).toEqual(["Static list"]);
    expect(screen.getByRole("textbox", { name: "Values" })).toHaveValue("prod, dev");
    expect(screen.queryByRole("spinbutton", { name: "Values offered" })).not.toBeInTheDocument();
    expect(screen.queryByText("Values are listed above")).not.toBeInTheDocument();
  });

  it("offers the mode for a pattern list as well, and for no other kind", () => {
    renderValues({ name: "db", type: "string", filter: { kind: "match" } });
    expect(mode()).toBeInTheDocument();
    cleanup();
    renderValues({ name: "id", type: "uuid" });
    expect(screen.queryByRole("radiogroup", { name: "Values from" })).not.toBeInTheDocument();
  });

  it("keeps Allow several values in both modes", () => {
    const { rerender } = renderValues({ name: "tenant", type: "string" });
    expect(screen.getByRole("checkbox", { name: "Allow several values at once" })).toBeInTheDocument();
    rerender({ name: "tenant", type: "string", filter: { options: ["a"] } });
    expect(screen.getByRole("checkbox", { name: "Allow several values at once" })).toBeInTheDocument();
  });

  it("switches to Static list without sending the lookup limit beside the values, and restores it on the way back", () => {
    const { onChange, rerender } = renderValues({ name: "tenant", type: "string", filter: { limit: 7 } });

    fireEvent.click(within(mode()).getByRole("radio", { name: "Static list" }));
    expect(onChange).toHaveBeenLastCalledWith({ filter: undefined });
    rerender({ name: "tenant", type: "string" });
    expect(selected()).toEqual(["Static list"]);
    expect(screen.getByRole("textbox", { name: "Values" })).toHaveValue("");

    fireEvent.change(screen.getByRole("textbox", { name: "Values" }), { target: { value: "prod, dev" } });
    expect(onChange).toHaveBeenLastCalledWith({ filter: { options: ["prod", "dev"] } });
    rerender({ name: "tenant", type: "string", filter: { options: ["prod", "dev"] } });

    fireEvent.click(within(mode()).getByRole("radio", { name: "Lookup" }));
    expect(onChange).toHaveBeenLastCalledWith({ filter: { limit: 7 } });
  });

  it("switches back to Static list with the values it had, without sending the limit beside them", () => {
    const { onChange, rerender } = renderValues({ name: "tenant", type: "string", filter: { options: ["prod", "dev"] } });

    fireEvent.click(within(mode()).getByRole("radio", { name: "Lookup" }));
    expect(onChange).toHaveBeenLastCalledWith({ filter: undefined });
    rerender({ name: "tenant", type: "string" });
    expect(selected()).toEqual(["Lookup"]);

    fireEvent.click(within(mode()).getByRole("radio", { name: "Static list" }));
    expect(onChange).toHaveBeenLastCalledWith({ filter: { options: ["prod", "dev"] } });
  });

  it("stays on Static list while its values are cleared", () => {
    const { rerender } = renderValues({ name: "tenant", type: "string", filter: { options: ["prod"] } });

    fireEvent.change(screen.getByRole("textbox", { name: "Values" }), { target: { value: "" } });
    rerender({ name: "tenant", type: "string" });
    expect(selected()).toEqual(["Static list"]);
  });

  it("keeps the other settings of the filter when the mode changes", () => {
    const { onChange } = renderValues({
      name: "tenant",
      type: "string",
      filter: { kind: "terms", multi: false, field: "tenant.keyword", limit: 9 },
    });

    fireEvent.click(within(mode()).getByRole("radio", { name: "Static list" }));
    expect(onChange).toHaveBeenLastCalledWith({
      filter: { kind: "terms", multi: false, field: "tenant.keyword" },
    });
  });

  it("selects neither mode when lookup is switched off, and choosing Lookup clears that", () => {
    const { onChange } = renderValues({ name: "trace", type: "string", filter: { lookup: false } });

    expect(selected()).toEqual([]);
    expect(screen.getByText(/typed rather than picked/)).toBeInTheDocument();
    fireEvent.click(within(mode()).getByRole("radio", { name: "Lookup" }));
    expect(onChange).toHaveBeenLastCalledWith({ filter: undefined });
  });
});

describe("ProfileFieldEditorForm value source", () => {
  const renderForm = ({
    field,
    providerType,
    rows,
  }: {
    field: ProfileColumn;
    providerType?: string;
    rows?: unknown[];
  }) => {
    const onChange = vi.fn();
    render(
      <JsonPathSampleRowsContext.Provider value={rows}>
        <QueryClientProvider client={new QueryClient()}>
          <ProfileFieldEditorForm
            field={field}
            columns={1}
            onChange={onChange}
            {...(providerType ? { providerType } : {})}
          />
        </QueryClientProvider>
      </JsonPathSampleRowsContext.Provider>,
    );
    return onChange;
  };
  const sources = () =>
    screen.getByRole("radiogroup", { name: "Value source" });

  it("offers one segment per way of producing the value, named for the provider", () => {
    renderForm({ field: { name: "level" }, providerType: "opensearch" });

    const radios = within(sources())
      .getAllByRole("radio")
      .map((radio) => radio.getAttribute("aria-label") ?? radio.textContent);
    expect(radios).toEqual(["OpenSearch field", "CEL", "JSONPath"]);
  });

  it("falls back to a generic Field segment without a known provider", () => {
    renderForm({ field: { name: "level" } });

    expect(within(sources()).getByRole("radio", { name: "Field" })).toBeChecked();
  });

  it("derives the initial mode from the key that is set and shows only that mode's input", () => {
    renderForm({ field: { name: "level", cel: "row.level" } });

    expect(within(sources()).getByRole("radio", { name: "CEL" })).toBeChecked();
    expect(screen.getByRole("textbox", { name: "CEL expression" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Field" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "JSONPath" })).not.toBeInTheDocument();
  });

  it("shows the field-name input, and neither CEL nor JSONPath, in field mode", () => {
    renderForm({ field: { name: "level", source: "log.level" } });

    expect(screen.getByRole("combobox", { name: "Field" })).toHaveValue("log.level");
    expect(screen.queryByRole("textbox", { name: "CEL expression" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "JSONPath" })).not.toBeInTheDocument();
  });

  it("shows the JSONPath input, and not CEL or the field name, in jsonpath mode", () => {
    renderForm({ field: { name: "level", jsonpath: "$.level", source: "payload" } });

    expect(within(sources()).getByRole("radio", { name: "JSONPath" })).toBeChecked();
    expect(screen.getByRole("textbox", { name: "JSONPath" })).toHaveValue("$.level");
    expect(screen.queryByRole("textbox", { name: "CEL expression" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Field" })).not.toBeInTheDocument();
  });

  it("clears the other modes' keys when switching, so the column never carries two", () => {
    const onChange = renderForm({
      field: { name: "level", source: "log.level" },
    });

    fireEvent.click(within(sources()).getByRole("radio", { name: "CEL" }));
    expect(onChange).toHaveBeenLastCalledWith({
      source: undefined,
      jsonpath: undefined,
    });
  });

  it("opens the chosen mode's input at once, though the column has no key of that mode yet", () => {
    renderForm({ field: { name: "level" } });

    fireEvent.click(within(sources()).getByRole("radio", { name: "CEL" }));
    expect(within(sources()).getByRole("radio", { name: "CEL" })).toBeChecked();
    expect(screen.getByRole("textbox", { name: "CEL expression" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Field" })).not.toBeInTheDocument();

    fireEvent.click(within(sources()).getByRole("radio", { name: "JSONPath" }));
    expect(screen.getByRole("textbox", { name: "JSONPath" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "CEL expression" })).not.toBeInTheDocument();
  });

  it("goes back to the mode of the keys when a different column is opened", () => {
    const onChange = vi.fn();
    const form = (field: ProfileColumn) => (
      <QueryClientProvider client={new QueryClient()}>
        <ProfileFieldEditorForm field={field} columns={1} onChange={onChange} />
      </QueryClientProvider>
    );
    const { rerender } = render(form({ name: "level" }));
    fireEvent.click(within(sources()).getByRole("radio", { name: "CEL" }));

    rerender(form({ name: "host" }));
    expect(within(sources()).getByRole("radio", { name: "Field" })).toBeChecked();
  });

  it("shows a column carrying two modes as invalid instead of picking one", () => {
    renderForm({ field: { name: "level", cel: "row.level", source: "log.level" } });

    expect(screen.getByRole("alert")).toHaveTextContent("cel, source");
    expect(within(sources()).queryByRole("radio", { checked: true })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "CEL expression" })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Field" })).not.toBeInTheDocument();
  });

  it("keeps the chosen mode's key when resolving an invalid column", () => {
    const onChange = renderForm({
      field: { name: "level", cel: "row.level", source: "log.level" },
    });

    fireEvent.click(within(sources()).getByRole("radio", { name: "CEL" }));
    expect(onChange).toHaveBeenLastCalledWith({
      source: undefined,
      jsonpath: undefined,
    });
  });

  it("offers the sampled row keys in the field-name picker and writes the pick to source", () => {
    const onChange = renderForm({
      field: { name: "level" },
      rows: [{ host: "a", log: { level: "info" } }, { host: "b" }],
    });

    fireEvent.focus(screen.getByRole("combobox", { name: "Field" }));
    expect(
      screen.getAllByRole("option").map((option) => option.textContent),
    ).toEqual(["host", "log", "log.level"]);

    fireEvent.mouseDown(screen.getByRole("option", { name: "log.level" }));
    expect(onChange).toHaveBeenLastCalledWith({ source: "log.level" });
  });

});

describe("ProfileFieldEditorForm filter field", () => {
  const renderForm = (field: ProfileColumn) => {
    const onChange = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ProfileFieldEditorForm field={field} columns={1} onChange={onChange} />
      </QueryClientProvider>,
    );
    return onChange;
  };
  const filtering = () => screen.getByRole("region", { name: "Filtering" });

  it("has no separate Backend field input anywhere: the filter's field lives under Value source", () => {
    renderForm({ name: "level", filter: { kind: "text" } });

    expect(screen.queryByRole("textbox", { name: "Backend field" })).not.toBeInTheDocument();
    expect(
      within(filtering()).queryByRole("textbox", { name: /field/i }),
    ).not.toBeInTheDocument();
  });

  it("hides the filter field in field mode, since the server filters on the source", () => {
    renderForm({ name: "level", source: "log.level" });

    expect(screen.queryByRole("textbox", { name: "Filter on field" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("textbox", { name: "Filter on a different field" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Filter on a different field…" }),
    ).toBeInTheDocument();
  });

  it("does not show a stored filter field that is just the source", () => {
    renderForm({ name: "level", source: "log.level", filter: { field: "log.level" } });
    expect(
      screen.queryByRole("textbox", { name: "Filter on a different field" }),
    ).not.toBeInTheDocument();

    cleanup();
    renderForm({ name: "message", filter: { field: "message" } });
    expect(
      screen.queryByRole("textbox", { name: "Filter on a different field" }),
    ).not.toBeInTheDocument();
  });

  it("shows a filter field that differs from the source as an override, with its value", () => {
    renderForm({ name: "message", filter: { field: "message.keyword" } });

    expect(
      screen.getByRole("textbox", { name: "Filter on a different field" }),
    ).toHaveValue("message.keyword");
    expect(
      screen.queryByRole("button", { name: "Filter on a different field…" }),
    ).not.toBeInTheDocument();
  });

  it("removes filter.field when the override is cleared", () => {
    const onChange = renderForm({
      name: "message",
      filter: { field: "message.keyword" },
    });

    fireEvent.change(
      screen.getByRole("textbox", { name: "Filter on a different field" }),
      { target: { value: "" } },
    );
    expect(onChange).toHaveBeenLastCalledWith({ filter: undefined });
  });

  it("keeps the rest of the filter when the override is cleared", () => {
    const onChange = renderForm({
      name: "message",
      filter: { kind: "text", field: "message.keyword" },
    });

    fireEvent.change(
      screen.getByRole("textbox", { name: "Filter on a different field" }),
      { target: { value: "" } },
    );
    expect(onChange).toHaveBeenLastCalledWith({ filter: { kind: "text" } });
  });

  it("opens an empty override from the affordance and writes what is typed to filter.field", () => {
    const onChange = renderForm({ name: "message" });

    fireEvent.click(
      screen.getByRole("button", { name: "Filter on a different field…" }),
    );
    const input = screen.getByRole("textbox", {
      name: "Filter on a different field",
    });
    expect(input).toHaveValue("");
    fireEvent.change(input, { target: { value: "message.keyword" } });
    expect(onChange).toHaveBeenLastCalledWith({
      filter: { field: "message.keyword" },
    });
  });

  it("shows Filter on field under the CEL expression, and not in Filtering", () => {
    renderForm({ name: "level", cel: "row.level" });

    const input = screen.getByRole("textbox", { name: "Filter on field" });
    const expression = screen.getByRole("textbox", { name: "CEL expression" });
    expect(
      expression.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).not.toBe(0);
    expect(filtering()).not.toContainElement(input);
    expect(screen.getAllByRole("textbox", { name: "Filter on field" })).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: "Filter on a different field…" }),
    ).not.toBeInTheDocument();
  });

  it("says filtering is off without the filter field, and writes it to filter.field", () => {
    const onChange = renderForm({ name: "level", cel: "row.level" });

    expect(screen.getByText(/filtering is off without it/i)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("textbox", { name: "Filter on field" }), {
      target: { value: "level.keyword" },
    });
    expect(onChange).toHaveBeenLastCalledWith({
      filter: { field: "level.keyword" },
    });
  });

  it("shows Filter on field in jsonpath mode too", () => {
    renderForm({ name: "level", jsonpath: "$.level" });

    expect(screen.getByRole("textbox", { name: "Filter on field" })).toBeInTheDocument();
  });

  it("offers no filter field when the column is not filtered", () => {
    renderForm({ name: "level", cel: "row.level", filter: { disabled: true } });

    expect(screen.queryByRole("textbox", { name: "Filter on field" })).not.toBeInTheDocument();
  });
});
