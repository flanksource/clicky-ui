import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { OtelTraceDetail } from "./OtelTraceDetail";
import { traceExample } from "./fixtures";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const exportUrl = (format: string) => `/t/1?as=${format}`;

it("copies the trace's own address when the host has one, and its ID otherwise", () => {
  const writeText = vi.fn(() => Promise.resolve());
  vi.stubGlobal("navigator", { clipboard: { writeText } });
  const { rerender } = render(<OtelTraceDetail trace={traceExample} onSelectSpan={() => undefined} permalink={() => "https://example.com/t/1"} />);
  fireEvent.click(screen.getByRole("button", { name: "Copy link to this trace" }));
  expect(writeText).toHaveBeenLastCalledWith("https://example.com/t/1");
  rerender(<OtelTraceDetail trace={traceExample} onSelectSpan={() => undefined} />);
  fireEvent.click(screen.getByRole("button", { name: "Copy trace ID" }));
  expect(writeText).toHaveBeenLastCalledWith(traceExample.summary.traceId);
});

it("offers the trace in each format and reports a refused download", async () => {
  const fetched = vi.fn((_url: string) => Promise.resolve(new Response("too many spans", { status: 422 })));
  vi.stubGlobal("fetch", fetched);
  render(<OtelTraceDetail trace={traceExample} onSelectSpan={() => undefined} exportUrl={exportUrl} />);
  fireEvent.click(screen.getByRole("button", { name: "Export" }));
  expect(screen.getAllByRole("menuitem").map(item => item.textContent)).toEqual(["JSON", "Markdown", "HTML", "PDF"]);
  fireEvent.click(screen.getByRole("menuitem", { name: "PDF" }));
  expect(fetched).toHaveBeenCalledWith("/t/1?as=pdf");
  expect(await screen.findByRole("alert")).toHaveTextContent("Export failed: too many spans");
});

it("copies the whole trace as Markdown for an AI chat", async () => {
  vi.stubGlobal("fetch", vi.fn((url: string) => Promise.resolve(new Response(`# ${url}`))));
  const written: Blob[] = [];
  vi.stubGlobal("ClipboardItem", class { constructor(readonly items: Record<string, Promise<Blob>>) {} });
  vi.stubGlobal("navigator", { clipboard: { write: async ([item]: { items: Record<string, Promise<Blob>> }[]) => { written.push(await item!.items["text/plain"]!); } } });
  render(<OtelTraceDetail trace={traceExample} onSelectSpan={() => undefined} exportUrl={exportUrl} />);
  fireEvent.click(screen.getByRole("button", { name: "Copy for AI" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Copied" })).toBeTruthy());
  const text = await new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsText(written[0]!);
  });
  expect(text).toBe("# /t/1?as=markdown");
});

it("offers no export without somewhere to export from", () => {
  render(<OtelTraceDetail trace={traceExample} onSelectSpan={() => undefined} />);
  expect(screen.queryByRole("button", { name: "Copy for AI" })).toBeNull();
});
