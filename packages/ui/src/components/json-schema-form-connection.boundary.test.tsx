import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CreateConnectionDialog } from "../connections/CreateConnectionDialog";
import { JsonSchemaForm } from "./JsonSchemaForm";
import { ConnectionCreateDialogProvider } from "./form-connection-context";
import type { JsonSchemaObject, LookupFetcher } from "./json-schema-form-types";

const DIALOG_FAILURE = "connection schema exploded";

vi.mock("../connections/CreateConnectionDialog", () => ({
  CreateConnectionDialog: () => {
    throw new Error(DIALOG_FAILURE);
  },
}));

const schema: JsonSchemaObject = {
  type: "object",
  properties: {
    db: {
      type: "string",
      title: "Database",
      format: "connection",
      "x-connection-types": ["postgres"],
      "x-clicky-lookup": { url: "/api/v1/lookup/t0/db", filter: "connection" },
    },
  },
};

const lookupFetcher: LookupFetcher = async () => [{ value: "connection://pg/main", label: "main", group: "Postgres" }];

afterEach(() => vi.restoreAllMocks());

describe("the new-connection dialog of a format: connection field", () => {
  it("shows a dialog that fails to render as an error the user can close, keeping the form usable", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <ConnectionCreateDialogProvider dialog={CreateConnectionDialog}>
        <JsonSchemaForm schema={schema} value={{}} onChange={vi.fn()} lookupFetcher={lookupFetcher} showPreferencesMenu={false} connectionApiBase="/api/v1" />
      </ConnectionCreateDialogProvider>,
    );
    fireEvent.focus(screen.getByRole("combobox"));
    await screen.findByRole("option", { name: /main/ });

    fireEvent.click(screen.getByRole("button", { name: "New Postgres connection…" }));

    const dialog = await screen.findByRole("dialog", { name: /New connection failed/ });
    expect(within(dialog).getByRole("alert").textContent).toContain(DIALOG_FAILURE);
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("combobox")).toBeTruthy();
  });
});
