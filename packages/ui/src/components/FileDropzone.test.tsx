import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FileDropzone, type FileUploadContext } from "./FileDropzone";

const file = (name: string, type = "application/pdf", size = 10) => new File([new Uint8Array(size)], name, { type });

type Deferred = { resolve: (value: string) => void; reject: (reason: unknown) => void; ctx: FileUploadContext; file: File };

/** An upload whose outcome the test decides, one deferred per call. */
function controlledUpload() {
  const calls: Deferred[] = [];
  const upload = vi.fn((candidate: File, ctx: FileUploadContext) => {
    return new Promise<string>((resolve, reject) => {
      calls.push({ resolve, reject, ctx, file: candidate });
      ctx.signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
    });
  });
  return { upload, calls };
}

const picker = (container: HTMLElement) => container.querySelector<HTMLInputElement>('input[type="file"]')!;
const select = (container: HTMLElement, ...files: File[]) =>
  fireEvent.change(picker(container), { target: { files } });
const row = (name: string) => screen.getByText(name).closest("li") as HTMLElement;

describe("FileDropzone", () => {
  it("states what it accepts and the size limit", () => {
    render(<FileDropzone upload={vi.fn()} accept=".pdf,.csv" maxSize={5 * 1024 * 1024} />);
    expect(screen.getByText(/Drag files here or click to browse/)).toBeInTheDocument();
    expect(screen.getByText(/\.pdf, \.csv/)).toBeInTheDocument();
    expect(screen.getByText(/5\.0 MB/)).toBeInTheDocument();
  });

  it("starts one upload per selected file with a progress callback and abort signal", async () => {
    const { upload, calls } = controlledUpload();
    const { container } = render(<FileDropzone upload={upload} multiple />);
    select(container, file("a.pdf"), file("b.pdf"));
    expect(upload).toHaveBeenCalledTimes(2);
    expect(calls.map((call) => call.file.name)).toEqual(["a.pdf", "b.pdf"]);
    expect(calls[0]!.ctx.signal.aborted).toBe(false);
    expect(within(row("a.pdf")).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    await act(async () => calls[0]!.resolve("ok"));
  });

  it("shows per-file progress as the upload reports it", async () => {
    const { upload, calls } = controlledUpload();
    const { container } = render(<FileDropzone upload={upload} />);
    select(container, file("a.pdf"), file("b.pdf"));
    act(() => calls[0]!.ctx.onProgress(0.4));
    expect(within(row("a.pdf")).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
    expect(within(row("b.pdf")).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "0");
    await act(async () => calls.forEach((call) => call.resolve("ok")));
  });

  it("marks a file uploaded and reports its result", async () => {
    const { upload, calls } = controlledUpload();
    const onUploaded = vi.fn();
    const { container } = render(<FileDropzone upload={upload} onUploaded={onUploaded} />);
    select(container, file("a.pdf"));
    await act(async () => calls[0]!.resolve("doc-17"));
    expect(within(row("a.pdf")).getByText("Uploaded")).toBeInTheDocument();
    expect(onUploaded.mock.calls).toEqual([[expect.objectContaining({ name: "a.pdf" }), "doc-17"]]);
  });

  it("rejects files of the wrong type or over the limit without uploading them", async () => {
    const { upload, calls } = controlledUpload();
    const { container } = render(<FileDropzone upload={upload} accept=".pdf" maxSize={100} />);
    select(container, file("ok.pdf", "application/pdf", 50), file("big.pdf", "application/pdf", 500), file("x.exe", "application/x-msdownload", 5));
    expect(upload).toHaveBeenCalledTimes(1);
    expect(within(row("big.pdf")).getByRole("alert")).toHaveTextContent("over the 100 B limit");
    expect(within(row("x.exe")).getByRole("alert")).toHaveTextContent("not an accepted file type");
    await act(async () => calls[0]!.resolve("ok"));
  });

  it("shows the failure reason and retries only that file", async () => {
    const { upload, calls } = controlledUpload();
    const { container } = render(<FileDropzone upload={upload} />);
    select(container, file("a.pdf"), file("b.pdf"));
    await act(async () => calls[0]!.reject(new Error("503 from storage")));
    await act(async () => calls[1]!.resolve("ok"));
    expect(within(row("a.pdf")).getByRole("alert")).toHaveTextContent("503 from storage");

    fireEvent.click(within(row("a.pdf")).getByRole("button", { name: "Retry" }));
    expect(upload).toHaveBeenCalledTimes(3);
    expect(calls[2]!.file.name).toBe("a.pdf");
    await act(async () => calls[2]!.resolve("ok"));
    expect(within(row("a.pdf")).getByText("Uploaded")).toBeInTheDocument();
  });

  it("retries every failed upload, and nothing else, from Retry failed", async () => {
    const { upload, calls } = controlledUpload();
    const { container } = render(<FileDropzone upload={upload} accept=".pdf" />);
    select(container, file("a.pdf"), file("b.pdf"), file("c.pdf"), file("bad.txt", "text/plain"));
    await act(async () => calls[0]!.reject(new Error("boom")));
    await act(async () => calls[1]!.resolve("ok"));
    await act(async () => calls[2]!.reject(new Error("boom")));
    fireEvent.click(screen.getByRole("button", { name: "Retry failed (2)" }));
    expect(calls.slice(3).map((call) => call.file.name)).toEqual(["a.pdf", "c.pdf"]);
    await act(async () => calls.slice(3).forEach((call) => call.resolve("ok")));
    expect(screen.queryByRole("button", { name: /Retry failed/ })).toBeNull();
  });

  it("aborts an in-flight upload on Cancel and lets it be retried", async () => {
    const { upload, calls } = controlledUpload();
    const { container } = render(<FileDropzone upload={upload} />);
    select(container, file("a.pdf"));
    fireEvent.click(within(row("a.pdf")).getByRole("button", { name: "Cancel" }));
    expect(calls[0]!.ctx.signal.aborted).toBe(true);
    await act(async () => undefined);
    expect(within(row("a.pdf")).getByText("Cancelled")).toBeInTheDocument();
    expect(within(row("a.pdf")).getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("uploads files dropped on the zone", async () => {
    const { upload, calls } = controlledUpload();
    render(<FileDropzone upload={upload} />);
    const zone = screen.getByRole("button", { name: /Drag files here/ });
    fireEvent.dragOver(zone, { dataTransfer: { files: [file("dropped.pdf")], types: ["Files"] } });
    expect(zone).toHaveAttribute("data-dragging", "true");
    fireEvent.drop(zone, { dataTransfer: { files: [file("dropped.pdf")], types: ["Files"] } });
    expect(calls.map((call) => call.file.name)).toEqual(["dropped.pdf"]);
    expect(zone).toHaveAttribute("data-dragging", "false");
    await act(async () => calls[0]!.resolve("ok"));
  });

  it("opens the native picker when the zone is clicked", () => {
    const { container } = render(<FileDropzone upload={vi.fn()} />);
    const click = vi.spyOn(picker(container), "click");
    fireEvent.click(screen.getByRole("button", { name: /Drag files here/ }));
    expect(click).toHaveBeenCalledOnce();
  });

  it("takes only one file and replaces the previous one when multiple is off", async () => {
    const { upload, calls } = controlledUpload();
    const { container } = render(<FileDropzone upload={upload} multiple={false} />);
    expect(picker(container)).not.toHaveAttribute("multiple");
    select(container, file("a.pdf"), file("b.pdf"));
    expect(upload).toHaveBeenCalledTimes(1);
    expect(within(row("b.pdf")).getByRole("alert")).toHaveTextContent("Only one file");
    select(container, file("c.pdf"));
    expect(calls[0]!.ctx.signal.aborted).toBe(true);
    expect(screen.queryByText("a.pdf")).toBeNull();
    await act(async () => calls[1]!.resolve("ok"));
  });

  it("ignores selections and drops while disabled", () => {
    const { upload } = controlledUpload();
    const { container } = render(<FileDropzone upload={upload} disabled />);
    select(container, file("a.pdf"));
    fireEvent.drop(screen.getByRole("button", { name: /Drag files here/ }), { dataTransfer: { files: [file("b.pdf")], types: ["Files"] } });
    expect(upload).not.toHaveBeenCalled();
  });

  it("aborts in-flight uploads when it unmounts", () => {
    const { upload, calls } = controlledUpload();
    const { container, unmount } = render(<FileDropzone upload={upload} />);
    select(container, file("a.pdf"));
    unmount();
    expect(calls[0]!.ctx.signal.aborted).toBe(true);
  });
});
