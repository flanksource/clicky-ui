import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { JsonPathSampleRowsContext } from "../query/jsonPathSample";
import { ProfileFieldTypeField } from "./profileFieldTypeField";
import { PROFILE_FIELD_TYPES } from "./profileFieldTypes";
import type { ProfileColumn } from "../wizard/profileWizardModel";

type MappingRequest = {
  profile: {
    columns: Array<{
      name: string;
      source: string;
      type: string;
      format?: string;
      unit?: string;
    }>;
  };
  rows: Array<Record<string, unknown>>;
};

/** Stands in for the server's mapping endpoint: one cell per requested type, a
 *  rejection for the types in `rejected`, and nothing to show for `empty`. */
function stubMapping({
  rejected = {},
  empty = [],
}: { rejected?: Record<string, string>; empty?: string[] } = {}) {
  const fetcher = vi.fn(async (_url: string, init: RequestInit) => {
    const request = JSON.parse(String(init.body)) as MappingRequest;
    const column = request.profile.columns[0]!;
    const reason = rejected[column.type];
    if (reason) return new Response(reason, { status: 422 });
    const text = `${column.type}(${String(request.rows[0]?.[column.source])})`;
    const cell = empty.includes(column.type)
      ? { kind: "text", children: [{ kind: "text" }] }
      : { kind: "text", text, plain: text };
    return new Response(
      JSON.stringify({
        document: {
          version: 1,
          node: {
            kind: "table",
            columns: [{ name: column.name, type: column.type }],
            rows: [{ cells: { [column.name]: cell } }],
          },
        },
      }),
      { status: 200 },
    );
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

function renderField(
  field: ProfileColumn,
  rows: unknown[],
  onChange = vi.fn(),
) {
  render(
    <JsonPathSampleRowsContext.Provider value={rows}>
      <ProfileFieldTypeField field={field} onChange={onChange} />
    </JsonPathSampleRowsContext.Provider>,
  );
  return onChange;
}

function openDropdown() {
  fireEvent.focus(screen.getByRole("combobox", { name: "Data type" }));
}

const optionTypes = () =>
  screen
    .queryAllByRole("option")
    .map((option) => option.textContent ?? "");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ProfileFieldTypeField", () => {
  it("lists every type without previews when nothing has been sampled", () => {
    const fetcher = stubMapping();
    renderField({ name: "duration" }, []);
    openDropdown();

    expect(
      screen.getAllByRole("option").map((option) => option.textContent),
    ).toEqual([...PROFILE_FIELD_TYPES]);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("lists every type bare until the previews arrive", () => {
    stubMapping();
    renderField({ name: "duration", type: "duration" }, [{ duration: 1500 }]);
    openDropdown();

    expect(
      screen.getAllByRole("option").map((option) => option.textContent),
    ).toEqual([...PROFILE_FIELD_TYPES]);
  });

  it("carries each type's rendered sample in its option", async () => {
    stubMapping();
    renderField({ name: "duration", type: "duration" }, [
      { duration: null },
      { duration: 1500 },
    ]);
    openDropdown();

    await waitFor(() =>
      expect(screen.getByRole("option", { name: /^bytes/ })).toHaveTextContent(
        "bytes(1500)",
      ),
    );
    expect(screen.getByRole("option", { name: /^duration/ })).toHaveTextContent(
      "duration(1500)",
    );
  });

  it("leaves out a type the server rejects the sample for", async () => {
    stubMapping({ rejected: { boolean: "expected boolean or SQL 0/1" } });
    renderField({ name: "duration", type: "duration" }, [{ duration: 352 }]);
    openDropdown();

    await waitFor(() =>
      expect(screen.getByRole("option", { name: /^bytes/ })).toHaveTextContent(
        "bytes(352)",
      ),
    );
    expect(optionTypes().some((text) => text.startsWith("boolean"))).toBe(false);
    expect(optionTypes()).toHaveLength(PROFILE_FIELD_TYPES.length - 1);
  });

  it("keeps the field's own type listed when it is incompatible, marked with the server's reason", async () => {
    const reason = "expected boolean or SQL 0/1, received float64(352)";
    stubMapping({ rejected: { boolean: reason } });
    renderField({ name: "duration", type: "boolean" }, [{ duration: 352 }]);
    openDropdown();

    await waitFor(() =>
      expect(screen.getByRole("option", { name: /^bytes/ })).toHaveTextContent(
        "bytes(352)",
      ),
    );
    const current = screen.getByRole("option", { name: /^boolean/ });
    expect(current).toHaveTextContent("Incompatible");
    expect(current.closest("[title]")).toHaveAttribute("title", reason);
    expect(optionTypes()).toHaveLength(PROFILE_FIELD_TYPES.length);
  });

  it("says so when a type has nothing to show for the value", async () => {
    stubMapping({ empty: ["number"] });
    renderField({ name: "duration", type: "duration" }, [{ duration: 352 }]);
    openDropdown();

    await waitFor(() =>
      expect(screen.getByRole("option", { name: /^number/ })).toHaveTextContent(
        "No value",
      ),
    );
  });

  it("sends the field's format and unit only for its own type", async () => {
    const fetcher = stubMapping();
    renderField(
      { name: "startTimeMillis", type: "datetime", format: "date", unit: "ms" },
      [{ startTimeMillis: 1793613600000 }],
    );

    await waitFor(() =>
      expect(fetcher).toHaveBeenCalledTimes(PROFILE_FIELD_TYPES.length),
    );
    const columns = fetcher.mock.calls.map(
      ([, init]) =>
        (JSON.parse(String(init.body)) as MappingRequest).profile.columns[0]!,
    );
    expect(columns.map((column) => column.type)).toEqual([
      ...PROFILE_FIELD_TYPES,
    ]);
    for (const column of columns) {
      if (column.type === "datetime") {
        expect(column).toMatchObject({ format: "date", unit: "ms" });
      } else {
        expect(column).not.toHaveProperty("format");
        expect(column).not.toHaveProperty("unit");
      }
    }
  });

  it("reads a dotted field's value from the nested document the sample holds", async () => {
    const fetcher = stubMapping();
    renderField({ name: "process.tags", type: "key_values" }, [
      { process: { tags: "[]" } },
    ]);

    await waitFor(() => expect(fetcher).toHaveBeenCalled());
    expect(
      (JSON.parse(String(fetcher.mock.calls[0]![1].body)) as MappingRequest).rows,
    ).toEqual([{ value: "[]" }]);
  });

  it("picks a type from its option", async () => {
    stubMapping();
    const onChange = renderField({ name: "duration", type: "duration" }, [
      { duration: 1500 },
    ]);
    openDropdown();

    await waitFor(() =>
      expect(screen.getByRole("option", { name: /^bytes/ })).toHaveTextContent(
        "bytes(1500)",
      ),
    );
    fireEvent.mouseDown(screen.getByRole("option", { name: /^bytes/ }));
    expect(onChange).toHaveBeenLastCalledWith({ type: "bytes" });
  });
});
