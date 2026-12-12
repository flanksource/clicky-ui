import { fireEvent, getDefaultNormalizer, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorDetails, PrettyStackTrace } from "./ErrorDetails";
import type { ErrorDiagnostics } from "./error-diagnostics";

const diagnostics: ErrorDiagnostics = {
  message: 'invalid profile sample request: json: unknown field "_id"',
  trace: "trace-42",
  time: "2026-08-11T09:30:00Z",
  context: [
    ["Query", "SELECT * FROM telemetry.logs"],
    ["Language", "sql"],
  ],
  stacktrace: "sample request failed\n  at profileQuery.ts:42:7",
};

const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");

describe("ErrorDetails", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    if (clipboardDescriptor) {
      Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
    } else {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  it("renders a message-only error with Copy but no empty expander", () => {
    render(<ErrorDetails diagnostics={{ message: diagnostics.message, context: [] }} />);
    expect(screen.getByText(diagnostics.message).closest("details")).toBeNull();
    expect(screen.queryByText("More details")).toBeNull();
    expect(screen.getByRole("button", { name: "Copy error details" })).toBeVisible();
  });

  it("copies the complete diagnostic report without expanding the details", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<ErrorDetails diagnostics={diagnostics} />);

    const details = screen.getByText(diagnostics.message).closest("details");
    if (!details) throw new Error("ErrorDetails did not render a details element");
    expect(details).not.toHaveAttribute("open");
    expect(screen.getByText("More details")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: "Copy error details" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    expect(writeText).toHaveBeenCalledWith(
      [
        `Error: ${diagnostics.message}`,
        `Page: ${window.location.origin}${window.location.pathname}`,
        `Trace: ${diagnostics.trace}`,
        `Time: ${diagnostics.time}`,
        "",
        "Context:",
        "Query: SELECT * FROM telemetry.logs",
        "Language: sql",
        "",
        "Stack trace:",
        diagnostics.stacktrace,
      ].join("\n"),
    );
    expect(details).not.toHaveAttribute("open");
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("renders long detail values as preformatted blocks and copies them with the report", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const sql = "SELECT scheme, premum\nFROM policies\nWHERE start >= $1";
    render(
      <ErrorDetails
        title="Failed to load /api/v1/profile/profile-om-malawi-scheme"
        diagnostics={{ ...diagnostics, details: [{ label: "Query", value: sql }] }}
      />,
    );

    expect(
      screen.getByText("Failed to load /api/v1/profile/profile-om-malawi-scheme"),
    ).toBeInTheDocument();
    const block = screen.getByText(sql, {
      normalizer: getDefaultNormalizer({ collapseWhitespace: false }),
    });
    expect(block.tagName).toBe("PRE");

    fireEvent.click(screen.getByRole("button", { name: "Copy error details" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    const report = writeText.mock.calls[0]?.[0] as string;
    expect(report).toContain(sql);
    expect(report.startsWith("Failed to load /api/v1/profile/profile-om-malawi-scheme: ")).toBe(
      true,
    );
  });

  it("renders summary actions whose clicks leave the details closed", () => {
    const onRetry = vi.fn();
    render(
      <ErrorDetails
        diagnostics={diagnostics}
        actions={
          <button type="button" onClick={onRetry}>
            Retry
          </button>
        }
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));

    expect(onRetry).toHaveBeenCalledOnce();
    expect(screen.getByText(diagnostics.message).closest("details")).not.toHaveAttribute("open");
  });

  it("surfaces clipboard failures without expanding the details", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    render(<ErrorDetails diagnostics={diagnostics} />);

    fireEvent.click(screen.getByRole("button", { name: "Copy error details" }));

    expect(await screen.findByRole("button", { name: "Copy failed" })).toBeInTheDocument();
    expect(screen.getByText(diagnostics.message).closest("details")).not.toHaveAttribute("open");
  });

  it("copies through the shared text-copy path when the Clipboard API is unavailable", async () => {
    Reflect.deleteProperty(navigator, "clipboard");
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, "execCommand", { value: execCommand, configurable: true });
    try {
      render(<ErrorDetails diagnostics={diagnostics} />);
      fireEvent.click(screen.getByRole("button", { name: "Copy error details" }));

      expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
      expect(execCommand).toHaveBeenCalledWith("copy");
      expect(screen.getByText(diagnostics.message).closest("details")).not.toHaveAttribute("open");
    } finally {
      Reflect.deleteProperty(document, "execCommand");
    }
  });
});

describe("PrettyStackTrace", () => {
  it("colours the error badge and headline with the destructive token, not fixed red shades", () => {
    const { container } = render(
      <PrettyStackTrace stacktrace={["Error: boom", "--- at worker.go:15 run"].join("\n")} />,
    );
    expect(screen.getByText("error")).toHaveClass("bg-destructive/10", "text-destructive");
    expect(container.innerHTML).not.toMatch(/\b(?:bg|text)-red-\d+\b/);
  });

  it("keeps recursive frame rows when a different frame is inserted", () => {
    const recursiveFrame = "--- at worker.go:15 recurse";
    const entryFrame = "--- at run.go:27 run";
    const initial = [recursiveFrame, recursiveFrame, entryFrame];
    const { rerender } = render(<PrettyStackTrace stacktrace={initial.join("\n")} />);
    const rows = screen.getAllByTitle("Copy stack frame");

    rerender(<PrettyStackTrace stacktrace={["--- at worker.go:15 process", ...initial].join("\n")} />);

    const updatedRows = screen.getAllByTitle("Copy stack frame");
    expect(rows.every((row, index) => updatedRows[index + 1] === row)).toBe(true);
    expect(updatedRows.map((row) => row.textContent)).toEqual([
      "#1processworker.go:15",
      "#2recurseworker.go:15",
      "#3recurseworker.go:15",
      "#4runrun.go:27",
    ]);
  });
});
