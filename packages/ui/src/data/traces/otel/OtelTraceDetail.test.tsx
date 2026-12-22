import { useState } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { OtelTraceDetail } from "./OtelTraceDetail";
import { traceExample } from "./fixtures";

afterEach(cleanup);
it("opens a grouped call's inspector and steps to the next visible span", () => {
  function Harness() {
    const [selected, setSelected] = useState("root");
    return <OtelTraceDetail trace={traceExample} selectedSpanId={selected} onSelectSpan={setSelected} />;
  }
  render(<Harness />);
  fireEvent.click(screen.getByRole("button", { name: "Expand database group" }));
  const rows = document.querySelectorAll<HTMLElement>("[data-row-id]");
  fireEvent.click(Array.from(rows).find(row => row.dataset.rowId === "orders")!);
  expect(screen.getByRole("heading", { name: "SELECT" })).toBeTruthy();
  expect(screen.getByText("SELECT * FROM orders", { selector: "pre" })).toBeTruthy();
  fireEvent.keyDown(screen.getByLabelText("Span waterfall"), { key: "ArrowDown" });
  expect(screen.getByText("SELECT * FROM customers", { selector: "pre" })).toBeTruthy();
});

it("renders the trace title through renderTitle instead of inline", () => {
  render(<OtelTraceDetail trace={traceExample} selectedSpanId="root" onSelectSpan={() => undefined} renderTitle={title => <header data-testid="slot">{title}</header>} />);
  expect(screen.getByTestId("slot")).toContainElement(screen.getByRole("heading", { level: 1 }));
  expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
});

it.each([
  { form: "placed", renderTitle: (title: React.ReactNode) => <header data-testid="title">{title}</header> },
  { form: "inline", renderTitle: undefined },
])("leaves the start date and time out of the $form trace title", ({ renderTitle }) => {
  const { container } = render(<OtelTraceDetail trace={traceExample} selectedSpanId="root" onSelectSpan={() => undefined} {...(renderTitle ? { renderTitle } : {})} />);
  const title = (renderTitle ? screen.getByTestId("title") : container.querySelector("h2")!.parentElement)!;
  expect(title).toHaveTextContent(traceExample.summary.services.join(", "));
  expect(title).not.toHaveTextContent(new Date(traceExample.summary.startedAt).toLocaleString());
});

it("lists span attributes, resource and OTLP metadata as sections of one properties table, all expanded until collapsed", () => {
  const span = traceExample.spans.find(candidate => candidate.spanId === "orders")!;
  const trace = { ...traceExample, spans: traceExample.spans.map(candidate => candidate === span ? { ...span, resource: { "service.name": "orders-api" }, otlp: { "scope.name": "example-sdk" } } : candidate) };
  render(<OtelTraceDetail trace={trace} selectedSpanId="orders" onSelectSpan={() => undefined} />);
  const sections = ["Attributes", "Resource", "OpenTelemetry metadata"].map(name => screen.getByRole("button", { name }));
  expect(sections.map(section => section.getAttribute("aria-expanded"))).toEqual(["true", "true", "true"]);
  expect(screen.getByText("orders-api")).toBeTruthy();
  expect(screen.getByText("example-sdk")).toBeTruthy();
  const resource = sections[1]!;
  fireEvent.click(resource);
  expect(resource.getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByText("orders-api")).toBeNull();
  expect(sections[0]!.closest("dl")).toBe(resource.closest("dl"));
});

it("gives every resource and attribute value its own copy button", () => {
  const writeText = vi.fn(() => Promise.resolve());
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const span = traceExample.spans.find(candidate => candidate.spanId === "orders")!;
  const resource = { "os.type": "linux" };
  const trace = { ...traceExample, spans: traceExample.spans.map(candidate => candidate === span ? { ...span, resource } : candidate) };
  render(<OtelTraceDetail trace={trace} selectedSpanId="orders" onSelectSpan={() => undefined} />);
  fireEvent.click(screen.getByRole("button", { name: "Copy os.type" }));
  expect(writeText).toHaveBeenCalledWith(resource["os.type"]);
  vi.unstubAllGlobals();
});

it("clips long SQL statements until explicitly expanded", () => {
  const statement = "SELECT * FROM orders; ".repeat(100);
  const trace = { ...traceExample, spans: traceExample.spans.map(span => span.spanId === "orders" ? { ...span, attributes: { ...span.attributes, "db.statement": statement } } : span) };
  render(<OtelTraceDetail trace={trace} selectedSpanId="orders" onSelectSpan={() => undefined} />);
  expect(screen.queryByText(statement, { selector: "pre" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Show all .* characters/ }));
  expect(screen.getByText(statement.trim(), { selector: "pre" })).toBeTruthy();
});

it("finds failed spans by searching for error", () => {
  const spans = traceExample.spans.map(span => ({ ...span, status: span.spanId === "orders" ? "ERROR" : "OK" }));
  render(<OtelTraceDetail trace={{ ...traceExample, spans }} selectedSpanId="root" onSelectSpan={() => undefined} />);
  fireEvent.change(screen.getByPlaceholderText(/search|filter|find/i), { target: { value: "error" } });
  const ids = Array.from(document.querySelectorAll<HTMLElement>("[data-row-id]")).map(row => row.dataset.rowId);
  expect(ids).toContain("orders");
  expect(ids).not.toContain("model");
});
