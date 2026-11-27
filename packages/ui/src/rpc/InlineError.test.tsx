import { fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorDetails } from "../data/diagnostics/ErrorDetails";
import { OperationsApiClientError } from "./apiClient";
import { InlineError } from "./InlineError";

const clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");

describe("InlineError", () => {
  afterEach(() => {
    if (clipboardDescriptor) {
      Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
    } else {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  it("runs the supplied recovery action without toggling the details", () => {
    const onClick = vi.fn();
    const { getByRole, container } = render(
      <InlineError
        title="Could not preview this clone"
        error={new Error("transfer procedures are missing")}
        runNow={{ onClick }}
      />,
    );

    fireEvent.click(getByRole("button", { name: "Run now" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(container.querySelector("details")).not.toHaveAttribute("open");
  });

  it("disables the recovery action while it is running", () => {
    const { getByRole } = render(
      <InlineError
        title="Could not preview this clone"
        error={new Error("transfer procedures are missing")}
        runNow={{ onClick: () => {}, loading: true }}
      />,
    );

    const button = getByRole("button", { name: "Running…" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("offers Retry in the error's own action row without toggling the details", () => {
    const onRetry = vi.fn();
    const { getByRole, container } = render(<InlineError title="Failed to load widgets" error={new Error("503")} onRetry={onRetry} />);

    fireEvent.click(getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
    expect(container.querySelector("summary")).toContainElement(getByRole("button", { name: "Retry" }));
    expect(container.querySelector("details")).not.toHaveAttribute("open");
  });

  it("disables Retry and says Retrying… while the retry is in flight", () => {
    const { getByRole, queryByRole } = render(<InlineError title="Failed" error={new Error("503")} onRetry={() => {}} retrying />);

    const button = getByRole("button", { name: "Retrying…" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("shows no Retry unless onRetry is given, and no Retry state from retrying alone", () => {
    const { queryByRole } = render(<InlineError title="Failed" error={new Error("503")} retrying />);
    expect(queryByRole("button", { name: /Retry/ })).toBeNull();
  });

  it("shows Retry beside Run now when both are given", () => {
    const { getAllByRole } = render(<InlineError title="Failed" error={new Error("x")} onRetry={() => {}} runNow={{ onClick: () => {} }} />);
    const names = getAllByRole("button").map((button) => button.textContent?.trim());
    expect(names.slice(0, 2)).toEqual(["Retry", "Run now"]);
  });

  it("announces the title and message as one alert and applies className to the card, as before", () => {
    const { getByRole, container } = render(<InlineError title="Failed to load widgets" error={new Error("503")} className="max-w-lg" />);
    const alert = getByRole("alert");
    expect(alert).toHaveTextContent("Failed to load widgets");
    expect(alert).toHaveTextContent("503");
    expect(container.firstElementChild).toBe(container.querySelector("details"));
    expect(container.querySelector("details")).toHaveClass("max-w-lg");
  });

  it("keeps the action row outside the alert, so Retry becoming Retrying… is not announced again", () => {
    const { getByRole, rerender } = render(<InlineError title="Failed" error={new Error("503")} onRetry={() => {}} runNow={{ onClick: () => {} }} />);
    const alert = getByRole("alert");
    expect(alert).not.toContainElement(getByRole("button", { name: "Retry" }));
    expect(alert).not.toContainElement(getByRole("button", { name: "Run now" }));
    expect(alert).not.toContainElement(getByRole("button", { name: "Copy error details" }));
    const before = alert.textContent;

    rerender(<InlineError title="Failed" error={new Error("503")} onRetry={() => {}} retrying runNow={{ onClick: () => {} }} />);
    expect(getByRole("button", { name: "Retrying…" })).toBeInTheDocument();
    expect(getByRole("alert")).toBe(alert);
    expect(alert.textContent).toBe(before);
  });

  it("leaves other ErrorDetails callers without an alert region", () => {
    const { queryByRole } = render(<ErrorDetails diagnostics={{ message: "boom", context: [] }} />);
    expect(queryByRole("alert")).toBeNull();
  });

  it("copies a report carrying the page, the failed request and the response body", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    window.history.pushState({}, "", "/cycle/get/abc?tab=details#dev/");

    const title = "Could not read the notification recordings";
    const serverMessage = "recording r-1 holds v2 records";
    const requestURL = "/api/v1/trace-results/cycle-recordings?cycle=ABC";
    const responseBody = JSON.stringify({ success: false, error: serverMessage, cli: "clicky x" });
    const error = new OperationsApiClientError(`GET ${requestURL} failed with 500`, {
      status: 500,
      method: "GET",
      url: requestURL,
      responseBody,
      responseData: JSON.parse(responseBody),
    });

    const { getByRole } = render(<InlineError title={title} error={error} />);
    fireEvent.click(getByRole("button", { name: "Copy error details" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledOnce());
    const report = writeText.mock.calls[0]![0] as string;
    expect(report.split("\n").slice(0, 2)).toEqual([
      `${title}: ${serverMessage}`,
      `Page: ${window.location.origin}/cycle/get/abc`,
    ]);
    expect(report).toContain("Method: GET");
    expect(report).toContain(`URL: ${requestURL}`);
    expect(report).toContain("Status: 500");
    expect(report).toContain(`Response:\n${responseBody}`);
  });
});
