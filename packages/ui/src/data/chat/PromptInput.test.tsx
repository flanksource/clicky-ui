import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PromptInput } from "./PromptInput";

describe("PromptInput", () => {
  it("collapses to one row until focused or holding a draft", () => {
    render(
      <>
        <PromptInput onSubmit={() => {}} toolbar={<button>Model</button>} />
        <button>Outside</button>
      </>,
    );
    const form = screen.getByRole("textbox").closest("form")!;
    const toolbarRow = screen.getByRole("button", { name: "Model" }).parentElement!;
    expect(form).toHaveAttribute("data-collapsed", "true");
    expect(toolbarRow).toHaveClass("hidden");

    act(() => screen.getByRole("textbox").focus());
    expect(form).toHaveAttribute("data-collapsed", "false");
    expect(toolbarRow).not.toHaveClass("hidden");

    const model = screen.getByRole("button", { name: "Model" });
    fireEvent.pointerDown(model);
    act(() => model.focus());
    expect(form).toHaveAttribute("data-collapsed", "false");

    const outside = screen.getByRole("button", { name: "Outside" });
    fireEvent.pointerDown(outside);
    expect(form).toHaveAttribute("data-collapsed", "true");

    act(() => screen.getByRole("textbox").focus());
    act(() => outside.focus());
    expect(form).toHaveAttribute("data-collapsed", "true");

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Hi" } });
    expect(form).toHaveAttribute("data-collapsed", "false");
  });

  it("clears a submission error when editing or reseeding the draft", () => {
    const submit = () => {
      throw new Error("Invalid request");
    };
    const { rerender } = render(<PromptInput onSubmit={submit} />);
    const textbox = screen.getByRole("textbox");
    const send = screen.getByRole("button", { name: "Send" });
    fireEvent.change(textbox, { target: { value: "Review" } });
    fireEvent.click(send);
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid request");
    fireEvent.change(textbox, { target: { value: "Explain" } });
    expect(screen.queryByRole("alert")).toBeNull();
    fireEvent.click(send);
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid request");
    rerender(
      <PromptInput onSubmit={submit} draft={{ id: 1, text: "Explain" }} />,
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(textbox).toHaveValue("Explain");
  });

  it("keeps a new draft with identical text after acceptance", async () => {
    let accept!: () => void;
    const pending = new Promise<void>((resolve) => {
      accept = resolve;
    });
    const submit = () => pending;
    const { rerender } = render(
      <PromptInput onSubmit={submit} draft={{ id: 1, text: "Review" }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    rerender(
      <PromptInput onSubmit={submit} draft={{ id: 2, text: "Review" }} />,
    );
    await act(async () => accept());
    expect(screen.getByRole("textbox")).toHaveValue("Review");
  });

  it("shows synchronous errors and accepts ignored callback results on retry", () => {
    const history: string[] = [];
    const { rerender } = render(
      <PromptInput
        onSubmit={() => {
          throw new Error("Invalid request");
        }}
      />,
    );
    const textbox = screen.getByRole("textbox");
    fireEvent.change(textbox, { target: { value: "Review" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Invalid request");
    expect(textbox).toHaveValue("Review");
    rerender(<PromptInput onSubmit={(text) => history.push(text)} />);
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(textbox).toHaveValue("");
  });

  it("clears a successful async void submission and keeps only newly added files", async () => {
    let accept!: () => void;
    const pending = new Promise<void>((resolve) => {
      accept = resolve;
    });
    const { container } = render(
      <PromptInput
        onSubmit={() => pending}
        enableAttachments
        attachmentUpload={async (file) => ({
          type: "file",
          filename: file.name,
          mediaType: "text/plain",
          attachmentId: file.name,
          url: file.name,
          size: file.size,
        })}
      />,
    );
    const input = container.querySelector('input[type="file"]')!;
    fireEvent.change(input, {
      target: { files: [new File([], "a.txt"), new File([], "b.txt")] },
    });
    await screen.findByText("a.txt");
    const textbox = screen.getByRole("textbox");
    fireEvent.change(textbox, { target: { value: "Review" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    fireEvent.click(screen.getAllByLabelText("Remove attachment")[1]!);
    fireEvent.change(input, { target: { files: [new File([], "c.txt")] } });
    await screen.findByText("c.txt");
    await act(async () => accept());
    expect(textbox).toHaveValue("");
    expect(screen.queryByText("a.txt")).toBeNull();
    expect(screen.getByText("c.txt")).toBeInTheDocument();
  });

  it("preserves the draft on a declined or rejected submission and allows retry", async () => {
    const submit = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockRejectedValueOnce(new Error("Upload failed"))
      .mockResolvedValueOnce(true);
    render(<PromptInput onSubmit={submit} />);
    const textbox = screen.getByRole("textbox");
    const send = screen.getByRole("button", { name: "Send" });
    fireEvent.change(textbox, { target: { value: "Review" } });
    await act(async () => {
      fireEvent.click(send);
    });
    expect(textbox).toHaveValue("Review");
    await act(async () => {
      fireEvent.click(send);
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Upload failed");
    expect(textbox).toHaveValue("Review");
    await act(async () => {
      fireEvent.click(send);
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(textbox).toHaveValue("");
  });

  it("keeps the default streaming behavior stop-only", () => {
    render(
      <PromptInput status="streaming" onSubmit={vi.fn()} onStop={vi.fn()} />,
    );

    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Send" }),
    ).not.toBeInTheDocument();
  });

  it("submits while streaming when explicitly enabled", () => {
    const onSubmit = vi.fn();
    render(
      <PromptInput
        status="streaming"
        allowSubmitWhileStreaming
        enableAttachments
        stopLabel="Interrupt"
        onSubmit={onSubmit}
        onStop={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Attach files")).toBeEnabled();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "btw" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(
      screen.getByRole("button", { name: "Interrupt" }),
    ).toBeInTheDocument();
    expect(onSubmit).toHaveBeenCalledWith("btw", []);
  });

  it("seeds the composer from a draft without submitting it", () => {
    const onSubmit = vi.fn();
    render(
      <PromptInput
        onSubmit={onSubmit}
        draft={{ id: 1, text: "Explain this figure" }}
      />,
    );

    expect(screen.getByRole("textbox")).toHaveValue("Explain this figure");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("re-seeds on a new id even when the text repeats, and not on the same id", () => {
    const draft = { id: 1, text: "Trace the formula" };
    const { rerender } = render(
      <PromptInput onSubmit={vi.fn()} draft={draft} />,
    );
    const textbox = screen.getByRole("textbox");

    fireEvent.change(textbox, { target: { value: "my own words" } });
    rerender(<PromptInput onSubmit={vi.fn()} draft={draft} />);
    expect(textbox).toHaveValue("my own words");

    rerender(
      <PromptInput onSubmit={vi.fn()} draft={{ id: 2, text: draft.text }} />,
    );
    expect(textbox).toHaveValue("Trace the formula");
  });

  describe("disabledReason", () => {
    const REASON = "Loading session…";

    it("shows the reason as the placeholder of the disabled textarea and blocks sending", () => {
      const onSubmit = vi.fn();
      render(
        <PromptInput
          disabled
          disabledReason={REASON}
          placeholder="Ask something"
          onSubmit={onSubmit}
        />,
      );

      const textbox = screen.getByRole("textbox");
      expect(textbox).toBeDisabled();
      expect(textbox).toHaveAttribute("placeholder", REASON);
      expect(textbox).toHaveAttribute("title", REASON);
      expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
      fireEvent.keyDown(textbox, { key: "Enter" });
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("ignores the reason while the input is enabled", () => {
      render(
        <PromptInput
          disabledReason={REASON}
          placeholder="Ask something"
          onSubmit={vi.fn()}
        />,
      );

      const textbox = screen.getByRole("textbox");
      expect(textbox).toBeEnabled();
      expect(textbox).toHaveAttribute("placeholder", "Ask something");
      expect(textbox).not.toHaveAttribute("title");
    });
  });
});
