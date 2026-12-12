import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createContext, createRef, useContext } from "react";
import { describe, expect, it, vi } from "vitest";
import { MdxEditorField, type MdxEditorHandle } from "./MdxEditorField";

describe("MdxEditorField parsing errors", () => {
  const invalid = "  <proposed_plan>\n# Plan\n</proposed_plan>\n";
  const corrected = "# Plan\n\n1. Fix the editor.";

  it("shows the import error and preserves the source for correction", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <MdxEditorField value={invalid} onChange={onChange} />
    );

    expect(await screen.findByRole("alert", {}, { timeout: 10_000 })).toHaveTextContent(
      /parsing|markdown/i
    );
    expect(
      screen.getByRole("textbox", { name: "Markdown source" })
    ).toHaveValue(invalid);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox", { name: "Markdown source" }), {
      target: { value: corrected },
    });
    expect(onChange).toHaveBeenCalledWith(corrected);

    rerender(<MdxEditorField value={corrected} />);
    expect(screen.getByRole("textbox", { name: "Markdown source" })).toHaveValue(corrected);
    fireEvent.click(screen.getByRole("button", { name: "Retry rich text" }));
    await waitFor(() =>
      expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    );
    expect(
      await screen.findByRole("heading", { name: "Plan" })
    ).toBeInTheDocument();
    expect(screen.getByText("Fix the editor.")).toBeInTheDocument();
  });

  it("clears a previous import error when the caller loads another document", async () => {
    const { rerender } = render(<MdxEditorField value={invalid} />);
    await screen.findByRole("alert");

    rerender(<MdxEditorField value={corrected} />);

    expect(await screen.findByRole("heading", { name: "Plan" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("reports invalid Markdown received after a valid document was loaded", async () => {
    const { rerender } = render(<MdxEditorField value={corrected} />);
    await screen.findByRole("heading", { name: "Plan" });

    rerender(<MdxEditorField value={invalid} readOnly />);

    await screen.findByRole("alert");
    const source = screen.getByRole("textbox", { name: "Markdown source" });
    expect(source).toHaveValue(invalid);
    expect(source).toBeDisabled();
  });
});

describe("MdxEditorField line-aware errors", () => {
  const broken = "# Plan\n\n<Journal date=>\n\ntext\n";

  it("shows the failing line and column with a source snippet, and reports it through onError", async () => {
    const onError = vi.fn();
    render(<MdxEditorField mdxSyntax value={broken} onError={onError} />);

    const alert = await screen.findByRole("alert", {}, { timeout: 10_000 });
    expect(alert).toHaveTextContent(/line 3/);
    expect(alert).toHaveTextContent("<Journal date=>");
    expect(alert.querySelector("pre")).toHaveTextContent("3 | <Journal date=>");
    expect(onError).toHaveBeenCalledOnce();
    expect(onError.mock.calls[0]![0]).toMatchObject({ kind: "parse", source: broken.trim(), line: 3, column: 15 });
  }, 15_000);

  it("reports a parse error without a position as the message alone", async () => {
    const onError = vi.fn();
    render(<MdxEditorField value={"  <proposed_plan>\n# Plan\n</proposed_plan>\n"} onError={onError} />);
    await screen.findByRole("alert", {}, { timeout: 10_000 });
    expect(onError.mock.calls[0]![0]).toMatchObject({ kind: "parse" });
    expect(screen.getByRole("alert").querySelector("pre")).toBeNull();
  }, 15_000);
});

describe("MdxEditorField imperative handle", () => {
  it("reads and replaces the document through the ref once the editor has loaded", async () => {
    const ref = createRef<MdxEditorHandle>();
    const onChange = vi.fn();
    render(<MdxEditorField ref={ref} value="# Plan" onChange={onChange} />);
    await screen.findByRole("heading", { name: "Plan" }, { timeout: 10_000 });
    expect(ref.current?.getMarkdown().trim()).toBe("# Plan");

    act(() => ref.current?.setMarkdown("# Revised"));
    expect(await screen.findByRole("heading", { name: "Revised" })).toBeInTheDocument();
    expect(ref.current?.getMarkdown().trim()).toBe("# Revised");
    expect(onChange).toHaveBeenLastCalledWith(expect.stringContaining("# Revised"));
  }, 15_000);

  it("works on the source textarea while the rich editor is unavailable", async () => {
    const ref = createRef<MdxEditorHandle>();
    const onChange = vi.fn();
    const invalid = "  <proposed_plan>\n# Plan\n</proposed_plan>\n";
    render(<MdxEditorField ref={ref} value={invalid} onChange={onChange} />);
    const source = (await screen.findByRole("textbox", { name: "Markdown source" }, { timeout: 10_000 })) as HTMLTextAreaElement;

    expect(ref.current?.getMarkdown()).toBe(invalid);
    act(() => ref.current?.setMarkdown("fixed"));
    expect(onChange).toHaveBeenLastCalledWith("fixed");

    source.setSelectionRange(0, 0);
    act(() => ref.current?.insertMarkdown("> note\n"));
    expect(onChange).toHaveBeenLastCalledWith(`> note\n${invalid}`);

    act(() => ref.current?.focus());
    expect(document.activeElement).toBe(source);
  }, 15_000);
});

describe("MdxEditorField layout and wrapping", () => {
  it("fills its container and scrolls internally in full-height mode", async () => {
    const { container } = render(<MdxEditorField fullHeight value="# Plan" />);
    await screen.findByRole("heading", { name: "Plan" }, { timeout: 10_000 });
    const root = container.querySelector("[data-full-height]");
    expect(root).toHaveAttribute("data-full-height", "true");
    expect(root).toHaveClass("h-full", "min-h-0", "flex");
    expect(container.querySelector(".clicky-mdx-editor-field")?.className).toContain("[&_.mdxeditor-root-contenteditable]:overflow-y-auto");
  }, 15_000);

  it("does not claim the full height by default", async () => {
    const { container } = render(<MdxEditorField value="# Plan" />);
    await screen.findByRole("heading", { name: "Plan" }, { timeout: 10_000 });
    expect(container.querySelector("[data-full-height]")).toBeNull();
  }, 15_000);

  it("mounts the editor inside the host's context wrapper so plugin UI can read it", async () => {
    const Host = createContext("missing");
    function Reader() {
      return <span data-testid="plugin-context">{useContext(Host)}</span>;
    }
    render(
      <MdxEditorField
        value="# Plan"
        toolbar={{ extra: <Reader /> }}
        wrapEditor={(editor) => <Host.Provider value="from-host">{editor}</Host.Provider>}
      />,
    );
    expect(await screen.findByTestId("plugin-context", {}, { timeout: 10_000 })).toHaveTextContent("from-host");
  }, 15_000);
});

describe("MdxEditorField mdxSyntax", () => {
  const unregisteredJsx = "<SlideSplit wide>\n<div>\n\n| Area | Control |\n| --- | --- |\n| Encryption | TLS 1.2+ |\n\n</div>\n</SlideSplit>\n";

  it("loads JSX blocks that have no registered descriptor", async () => {
    render(<MdxEditorField mdxSyntax value={unregisteredJsx} />);

    expect(await screen.findByText("TLS 1.2+", {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  }, 15_000);

  it("still rejects JSX blocks in plain markdown", async () => {
    render(<MdxEditorField value={unregisteredJsx} />);

    expect(await screen.findByRole("alert", {}, { timeout: 10_000 })).toHaveTextContent(/mdxJsxFlowElement/);
  }, 15_000);
});
