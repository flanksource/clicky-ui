import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { JsonPathSampleRowsContext } from "../query/jsonPathSample";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { patchProfileField, type ProfileColumn } from "../wizard/profileWizardModel";
import { ProfileFieldEditorForm } from "./profileFieldEditor";
import { ProfileFieldFilterPreview, ProfileFieldPreview } from "./profileFieldPreview";
import { ProfileFieldTypeField } from "./profileFieldTypeField";
import { PROFILE_FIELD_TYPES } from "./profileFieldTypes";
import { ProfileFieldSidebarList } from "./profileFieldList";
import { useProfileFieldState } from "./profileFieldState";

const meta = {
  title: "Profiles/Fields",
  parameters: {
    layout: "padded",
    docs: {
      description: {
        component:
          "The profile field editor's list and preview. The sidebar list marks fields that are hidden from the default table and fields that offer no filter. The preview renders the field's sampled value as a table cell for every data type, and as the filter control the results table would build.",
      },
    },
  },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const columns: ProfileColumn[] = [
  { name: "startTimeMillis", type: "datetime", kind: "timestamp" },
  { name: "process.serviceName", label: "Service", type: "string" },
  { name: "references", type: "string", hidden: true },
  { name: "traceID", type: "string", hidden: true },
  { name: "tags", type: "key_values", hidden: true, filter: { disabled: true } },
  { name: "source_index", type: "string", filter: { disabled: true } },
];

function SidebarStory() {
  const [configured, setConfigured] = useState(columns);
  const [activeName, setActiveName] = useState(columns[0]?.name);
  const state = useProfileFieldState({
    discovered: columns,
    configured,
    activeName,
    onConfiguredChange: setConfigured,
    onActiveNameChange: setActiveName,
  });
  return (
    <div className="w-72 rounded-md border bg-card p-2">
      <ProfileFieldSidebarList state={state} />
    </div>
  );
}

export const HiddenAndFilterableFields: Story = {
  render: () => <SidebarStory />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole("img", { name: "Hidden column" })).toHaveLength(3);
    // Every column but the two whose filtering is off carries the filter icon.
    await expect(canvas.getAllByRole("img", { name: "Filterable" })).toHaveLength(4);
  },
};

// Storybook has no query service to ask, so the mapping endpoint is answered
// with the sampled value as text. The app asks the real endpoint, which formats
// the value per data type.
function useStubbedMapping() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const original = window.fetch;
    window.fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (!url.endsWith("/profile/sample/mapping")) return original(input, init);
      const request = JSON.parse(String(init?.body)) as {
        profile: { columns: Array<{ name: string; source: string; type?: string }> };
        rows: Array<Record<string, unknown>>;
      };
      const column = request.profile.columns[0]!;
      // The server refuses a value its type cannot hold; the stub refuses
      // booleans so the dropdown shows an incompatible type being left out.
      if (column.type === "boolean") {
        return new Response("expected boolean or SQL 0/1", { status: 422 });
      }
      const text = `${column.type ?? "auto"}: ${String(request.rows[0]?.[column.source])}`;
      return new Response(
        JSON.stringify({
          document: {
            version: 1,
            node: {
              kind: "table",
              columns: [{ name: column.name }],
              rows: [{ cells: { [column.name]: { kind: "text", text, plain: text } } }],
            },
          },
        }),
        { status: 200 },
      );
    };
    setReady(true);
    return () => {
      window.fetch = original;
    };
  }, []);
  return ready;
}

function PreviewStory({ field }: { field: ProfileColumn }) {
  const ready = useStubbedMapping();
  const [current, setCurrent] = useState(field);
  if (!ready) return null;
  return (
    <JsonPathSampleRowsContext.Provider
      value={[
        { level: "info", durationMs: 1500 },
        { level: "error", durationMs: 20 },
        { level: "warn", durationMs: 480 },
      ]}
    >
      <div className="grid max-w-xl gap-4">
        <ProfileFieldTypeField
          field={current}
          onChange={(patch) => setCurrent((value) => ({ ...value, ...patch }))}
        />
        <ProfileFieldPreview field={current} columns={1} />
        <ProfileFieldFilterPreview field={current} />
      </div>
    </JsonPathSampleRowsContext.Provider>
  );
}

export const DataTypeDropdown: Story = {
  render: () => <PreviewStory field={{ name: "durationMs", label: "Duration", type: "number" }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const menu = within(canvasElement.ownerDocument.body);
    await userEvent.click(canvas.getByRole("combobox", { name: "Data type" }));
    await waitFor(() =>
      expect(menu.getByRole("option", { name: /^bytes/ })).toHaveTextContent("bytes: 1500"),
    );
    await expect(menu.queryByRole("option", { name: /^boolean/ })).toBeNull();
  },
};

export const PreviewValueList: Story = {
  render: () => <PreviewStory field={{ name: "level", label: "Level", type: "string" }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("combobox", { name: "Level" })).toBeVisible();
  },
};

export const PreviewNumericRange: Story = {
  render: () => <PreviewStory field={{ name: "durationMs", label: "Duration", type: "number" }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Numeric range")).toBeVisible();
  },
};

export const PreviewFilteringOff: Story = {
  render: () => (
    <PreviewStory
      field={{ name: "level", type: "string", filter: { disabled: true } }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("region", { name: "Preview" })).toBeVisible();
    await expect(canvas.queryByRole("group", { name: "Filter preview" })).toBeNull();
  },
};

function ValueSourceStory({ initial }: { initial: ProfileColumn }) {
  const [field, setField] = useState(initial);
  const [client] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={client}>
      <JsonPathSampleRowsContext.Provider
        value={[{ host: "a", log: { level: "info" } }]}
      >
        <div className="max-w-xl">
          <ProfileFieldEditorForm
            field={field}
            columns={1}
            providerType="opensearch"
            onChange={(patch) => setField((value) => patchProfileField(value, patch))}
          />
        </div>
      </JsonPathSampleRowsContext.Provider>
    </QueryClientProvider>
  );
}

export const ValueSourceModes: Story = {
  render: () => <ValueSourceStory initial={{ name: "level", source: "log.level" }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("radio", { name: "OpenSearch field" })).toBeChecked();
    await userEvent.click(canvas.getByRole("radio", { name: "CEL" }));
    await expect(canvas.getByRole("textbox", { name: "CEL expression" })).toBeVisible();
    await expect(canvas.queryByRole("combobox", { name: "OpenSearch field" })).toBeNull();
    await userEvent.click(canvas.getByRole("radio", { name: "JSONPath" }));
    await expect(canvas.queryByRole("textbox", { name: "CEL expression" })).toBeNull();
  },
};

export const ValueSourceInvalid: Story = {
  render: () => (
    <ValueSourceStory initial={{ name: "level", cel: "row.level", source: "log.level" }} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("alert")).toBeVisible();
    await userEvent.click(canvas.getByRole("radio", { name: "CEL" }));
    await expect(canvas.queryByRole("alert")).toBeNull();
  },
};

export const PreviewWithoutSample: Story = {
  render: () => (
    <JsonPathSampleRowsContext.Provider value={[]}>
      <div className="grid max-w-xl gap-4">
        <ProfileFieldTypeField field={{ name: "level", type: "string" }} onChange={fn()} />
        <ProfileFieldPreview field={{ name: "level", type: "string" }} columns={1} />
      </div>
    </JsonPathSampleRowsContext.Provider>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("Run a sample to preview this field.")).toBeVisible();
    await userEvent.click(canvas.getByRole("combobox", { name: "Data type" }));
    await expect(
      await within(canvasElement.ownerDocument.body).findAllByRole("option"),
    ).toHaveLength(PROFILE_FIELD_TYPES.length);
  },
};
