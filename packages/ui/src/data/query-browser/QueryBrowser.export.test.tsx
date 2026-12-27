import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryBrowser } from "./QueryBrowser";
import type { QueryBrowserExport, QueryBrowserResult } from "./QueryBrowser.types";

const runAndOpenExport = async (result: QueryBrowserResult, onExport?: QueryBrowserExport) => {
  render(
    <QueryBrowser
      id="db-export"
      initialQuery="SELECT id FROM t"
      language="sql"
      execute={vi.fn().mockResolvedValue(result)}
      {...(onExport ? { onExport } : {})}
    />,
  );
  fireEvent.click(screen.getByRole("button", { name: "Run" }));
  await screen.findByRole("table");
};

const openExport = async () => {
  fireEvent.click(screen.getByRole("button", { name: "Open column menu" }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Export…" }));
};

describe("QueryBrowser export", () => {
  beforeEach(() => window.localStorage.clear());

  it("exports every row of a paged result, or the page shown", async () => {
    const onExport = vi.fn().mockResolvedValue(undefined);
    await runAndOpenExport(
      { rows: [{ id: 1 }], pagination: { mode: "offset", limit: 50, offset: 100, hasMore: true } },
      onExport,
    );
    await openExport();
    fireEvent.click(screen.getByLabelText(/^All rows/));
    fireEvent.click(screen.getByRole("button", { name: "Download" }));

    await waitFor(() =>
      expect(onExport).toHaveBeenCalledWith({
        query: "SELECT id FROM t",
        options: {},
        format: "csv",
        scope: "all",
        pagination: { limit: 50, offset: 100 },
      }, expect.any(Function)),
    );
  });

  it("offers no ranges for a result without pages, and keeps the dialog open on a failure", async () => {
    const onExport = vi.fn().mockRejectedValue(new Error("must only read"));
    await runAndOpenExport({ rows: [{ id: 1 }] }, onExport);
    await openExport();
    expect(screen.queryByLabelText(/^All rows/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Download" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("must only read");
    expect(onExport).toHaveBeenCalledWith({ query: "SELECT id FROM t", options: {}, format: "csv" }, expect.any(Function));
  });

  it("counts the rows as they are written, and opens again if a hidden export fails", async () => {
    let fail: (cause: Error) => void = () => undefined;
    const onExport = vi.fn((_request: unknown, onProgress: (rows: number) => void) => {
      onProgress(12_000);
      return new Promise<void>((_, reject) => {
        fail = reject;
      });
    });
    await runAndOpenExport({ rows: [{ id: 1 }] }, onExport);
    await openExport();
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    expect(await screen.findByRole("status")).toHaveTextContent("12,000 rows so far");

    fireEvent.click(screen.getByRole("button", { name: "Continue in background" }));
    expect(screen.queryByRole("status")).toBeNull();
    fail(new Error("connection reset"));
    expect(await screen.findByRole("alert")).toHaveTextContent("connection reset");
  });

  it("offers no export without a host that writes one", async () => {
    await runAndOpenExport({ rows: [{ id: 1 }] });
    expect(screen.queryByRole("button", { name: "Open column menu" })).toBeNull();
  });
});
