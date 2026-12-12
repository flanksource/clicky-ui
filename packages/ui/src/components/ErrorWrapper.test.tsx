import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorWrapper } from "./ErrorWrapper";
import type { ErrorDiagnostics } from "../data/diagnostics/error-diagnostics";

function BrokenPage(): never {
  throw new Error("Unable to load the account dashboard", {
    cause: "upstream request returned HTTP 502",
  });
}

describe("ErrorWrapper", () => {
  it("keeps host controls mounted and lets a custom fallback reset the failed subtree", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(
      <div>
        <button>Host navigation</button>
        <ErrorWrapper
          renderFallback={({ report, reset }) => (
            <div>
              <pre>{report}</pre>
              <button onClick={reset}>Retry page</button>
            </div>
          )}
        >
          <BrokenPage />
        </ErrorWrapper>
      </div>,
    );
    await waitFor(() =>
      expect(screen.getByText(/React component stack:/)).toBeTruthy(),
    );
    expect(
      screen.getByRole("button", { name: "Host navigation" }),
    ).toBeTruthy();
    rerender(
      <div>
        <button>Host navigation</button>
        <ErrorWrapper
          renderFallback={({ reset }) => (
            <button onClick={reset}>Retry page</button>
          )}
        >
          <p>Recovered page</p>
        </ErrorWrapper>
      </div>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Retry page" }));
    expect(screen.getByText("Recovered page")).toBeTruthy();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("hands a custom fallback the normalized diagnostics with the React component stack", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    let received: ErrorDiagnostics | undefined;
    render(
      <ErrorWrapper
        renderFallback={({ diagnostics }) => {
          received = diagnostics;
          return null;
        }}
      >
        <BrokenPage />
      </ErrorWrapper>,
    );
    await waitFor(() => expect(received?.stacktrace).toContain("React component stack:"));
    expect({
      message: received?.message,
      cause: received?.context.find(([label]) => label === "cause")?.[1],
    }).toEqual({
      message: "Unable to load the account dashboard",
      cause: "upstream request returned HTTP 502",
    });
  });

  it("renders a full-page diagnostic fallback and copies a support-ready report", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <ErrorWrapper>
        <BrokenPage />
      </ErrorWrapper>,
    );

    const fallback = screen.getByRole("alert");
    expect(fallback).toHaveClass("min-h-dvh");
    expect(
      screen.getByRole("heading", { name: "Something went wrong" }),
    ).toBeInTheDocument();
    expect(fallback).toHaveTextContent("Unable to load the account dashboard");

    fireEvent.click(screen.getByRole("button", { name: "Copy error report" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    const report = writeText.mock.calls[0]?.[0];
    expect(report).toEqual(
      expect.stringContaining("Error: Unable to load the account dashboard"),
    );
    expect(report).toEqual(
      expect.stringContaining("Cause: upstream request returned HTTP 502"),
    );
    expect(report).toEqual(expect.stringContaining("Page: http://localhost"));
    expect(report).toEqual(expect.stringContaining("React component stack:"));
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Copied" }),
      ).toBeInTheDocument();
      expect(liveRegion(fallback)).toHaveTextContent(
        "Error details copied to clipboard.",
      );
    });
  });

  it("announces a clipboard failure in the live region", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(
      <ErrorWrapper>
        <BrokenPage />
      </ErrorWrapper>,
    );

    const fallback = screen.getByRole("alert");
    expect(liveRegion(fallback)).toHaveTextContent("");

    fireEvent.click(screen.getByRole("button", { name: "Copy error report" }));

    await waitFor(() =>
      expect(liveRegion(fallback)).toHaveTextContent(
        "Clipboard access failed. Expand the error details to copy individual values.",
      ),
    );
  });

  it("keeps the query string and fragment out of the copied report", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    const original = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    window.history.replaceState(
      {},
      "",
      "/accounts/42?access_token=sk-live-secret&q=invoice#billing",
    );

    try {
      render(
        <ErrorWrapper>
          <BrokenPage />
        </ErrorWrapper>,
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Copy error report" }),
      );
      await waitFor(() => expect(writeText).toHaveBeenCalledOnce());

      const report = writeText.mock.calls[0]?.[0];
      expect(
        report?.split("\n").find((line: string) => line.startsWith("Page: ")),
      ).toBe(`Page: ${window.location.origin}/accounts/42`);
      expect(report).not.toEqual(expect.stringContaining("sk-live-secret"));
      expect(report).not.toEqual(expect.stringContaining("q=invoice"));
      expect(report).not.toEqual(expect.stringContaining("#billing"));
    } finally {
      window.history.replaceState({}, "", original);
    }
  });
});

function Flaky({ fail }: { fail: boolean }) {
  if (fail) throw new Error("page exploded");
  return <p>healthy page</p>;
}

describe("ErrorWrapper resetKeys", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("recovers when a reset key changes after a failure and calls onReset with the keys", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const onReset = vi.fn();
    const { rerender } = render(
      <ErrorWrapper resetKeys={["/a"]} onReset={onReset}>
        <Flaky fail />
      </ErrorWrapper>,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    rerender(
      <ErrorWrapper resetKeys={["/b"]} onReset={onReset}>
        <Flaky fail={false} />
      </ErrorWrapper>,
    );
    await waitFor(() => expect(screen.getByText("healthy page")).toBeTruthy());
    expect(onReset).toHaveBeenCalledWith({ previous: ["/a"], next: ["/b"] });
  });

  it("stays failed while the keys are unchanged, even when the children are fixed", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(
      <ErrorWrapper resetKeys={["/a"]}>
        <Flaky fail />
      </ErrorWrapper>,
    );
    rerender(
      <ErrorWrapper resetKeys={["/a"]}>
        <Flaky fail={false} />
      </ErrorWrapper>,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.queryByText("healthy page")).toBeNull();
  });

  it("does not reset on the render that follows the crash when the keys changed with it", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { rerender } = render(
      <ErrorWrapper resetKeys={["/a"]}>
        <p>fine</p>
      </ErrorWrapper>,
    );
    rerender(
      <ErrorWrapper resetKeys={["/b"]}>
        <Flaky fail />
      </ErrorWrapper>,
    );
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});

describe("ErrorWrapper inline variant", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders inside a host region: no nested main landmark and no viewport-height takeover", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <main>
        <ErrorWrapper variant="inline">
          <BrokenPage />
        </ErrorWrapper>
      </main>,
    );
    const alert = screen.getByRole("alert");
    expect(alert.tagName).toBe("SECTION");
    expect(alert).not.toHaveClass("min-h-dvh");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeTruthy();
  });

  it("themes the fallback with tokens rather than fixed colours", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = render(
      <ErrorWrapper variant="inline">
        <BrokenPage />
      </ErrorWrapper>,
    );
    expect(container.querySelector('[data-slot="error-wrapper"]')?.className).toMatch(/bg-background/);
    expect(container.innerHTML).not.toMatch(/\b(?:bg|text|border)-(?:red|rose|amber|slate|gray|zinc)-\d{2,3}\b/);
  });
});

function liveRegion(fallback: HTMLElement): HTMLElement {
  const region = fallback.querySelector<HTMLElement>('[aria-live="polite"]');
  if (!region) throw new Error("ErrorWrapper is missing its live region");
  return region;
}
