import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ConfirmDialog, type ConfirmDialogProps, type ConfirmOptions, type ConfirmReasonOptions } from "./ConfirmDialog";
import { useConfirm } from "./useConfirm";

const OPTIONS: Omit<ConfirmOptions, "reason"> = {
  title: "Run template against dev?",
  warning: "Custom SQL functions may change data.",
  confirmLabel: "Run",
};

function Harness({ options, onResult }: { options: Omit<ConfirmOptions, "reason">; onResult: (ok: boolean) => void }) {
  const { confirm, dialog } = useConfirm();
  const ask = async () => onResult(await confirm(options));
  return (
    <>
      <button type="button" onClick={ask}>
        ask
      </button>
      {dialog}
    </>
  );
}

function ask(options: Omit<ConfirmOptions, "reason"> = OPTIONS) {
  const onResult = vi.fn();
  const view = render(<Harness options={options} onResult={onResult} />);
  fireEvent.click(screen.getByRole("button", { name: "ask" }));
  return { onResult, view };
}

afterEach(() => vi.restoreAllMocks());

describe("useConfirm", () => {
  it("shows the warning and resolves true when confirmed", async () => {
    const { onResult } = ask();
    expect(screen.getByText("Custom SQL functions may change data.")).toBeTruthy();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Run" })));
    expect({ result: onResult.mock.calls, dialog: screen.queryByRole("dialog") }).toEqual({ result: [[true]], dialog: null });
  });

  it("resolves false when cancelled", async () => {
    const { onResult } = ask();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancel" })));
    expect(onResult.mock.calls).toEqual([[false]]);
  });

  it("asks again on every call, with no option to skip the prompt", async () => {
    const { onResult } = ask();
    expect(screen.queryByRole("checkbox")).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Run" })));
    fireEvent.click(screen.getByRole("button", { name: "ask" }));
    expect({ result: onResult.mock.calls, dialog: screen.getByRole("dialog") !== null }).toEqual({ result: [[true]], dialog: true });
  });

  it("resolves false when the owner unmounts while the prompt is open", async () => {
    const { onResult, view } = ask();
    await act(async () => view.unmount());
    expect(onResult.mock.calls).toEqual([[false]]);
  });
});

describe("ConfirmDialog pending and error", () => {
  const dialog = (extra: Partial<ConfirmDialogProps> = {}) => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog open title="Delete group?" confirmLabel="Delete" variant="destructive" onConfirm={onConfirm} onCancel={onCancel} {...extra} />);
    return { onConfirm, onCancel };
  };

  it("leaves the confirm button live and unmarked when nothing is pending", () => {
    const { onConfirm } = dialog();
    const confirm = screen.getByRole("button", { name: "Delete" });
    expect(confirm).toBeEnabled();
    expect(confirm).not.toHaveAttribute("aria-busy");
    fireEvent.click(confirm);
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("disables and marks the confirm button busy while pending, so it cannot fire twice", () => {
    const { onConfirm } = dialog({ pending: true });
    const confirm = screen.getByRole("button", { name: /Delete/ });
    expect(confirm).toBeDisabled();
    expect(confirm).toHaveAttribute("aria-busy", "true");
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("keeps Cancel and Escape available while pending, as the library's other submit dialogs do", () => {
    const { onCancel } = dialog({ pending: true });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it("announces a server refusal as an alert, separate from the warning callout", () => {
    dialog({ warning: "Deletes every member.", error: "409: group is in use" });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("409: group is in use");
    expect(alert).toHaveAttribute("data-slot", "modal-error");
    expect(screen.getByText("Deletes every member.").closest('[role="alert"]')).toBeNull();
  });

  it("renders no alert without an error", () => {
    dialog({ warning: "Deletes every member." });
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("ConfirmDialog reason", () => {
  const REASON = { label: "Rejection reason", placeholder: "Why is this rejected?", required: true };
  const dialog = (reason?: ConfirmReasonOptions) => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog open title="Reject 3 requests?" confirmLabel="Reject" {...(reason ? { reason } : {})} onConfirm={onConfirm} onCancel={vi.fn()} />);
    return { onConfirm };
  };

  it("renders no reason field unless asked for one", () => {
    dialog();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("labels the field and keeps confirm disabled while a required reason is blank", () => {
    const { onConfirm } = dialog(REASON);
    const field = screen.getByRole("textbox", { name: "Rejection reason" });
    expect(field).toHaveAttribute("placeholder", "Why is this rejected?");
    expect(field).toBeRequired();
    const confirm = screen.getByRole("button", { name: "Reject" });
    expect(confirm).toBeDisabled();
    fireEvent.change(field, { target: { value: "   " } });
    expect(confirm).toBeDisabled();
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("confirms with the trimmed reason once one is typed", () => {
    const { onConfirm } = dialog(REASON);
    fireEvent.change(screen.getByRole("textbox", { name: "Rejection reason" }), { target: { value: "  Duplicate invoice  " } });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(onConfirm.mock.calls).toEqual([["Duplicate invoice"]]);
  });

  it("allows confirming an optional reason left empty, passing an empty string", () => {
    const { onConfirm } = dialog({ label: "Note" });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));
    expect(onConfirm.mock.calls).toEqual([[""]]);
  });

  it("passes no reason argument when the dialog has no reason field", () => {
    const onConfirm = vi.fn();
    render(<ConfirmDialog open title="Delete?" confirmLabel="Delete" onConfirm={onConfirm} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onConfirm.mock.calls).toEqual([[undefined]]);
  });
});

describe("useConfirm confirmWithReason", () => {
  function ReasonHarness({ onResult }: { onResult: (result: { reason: string } | null) => void }) {
    const { confirmWithReason, dialog } = useConfirm();
    return (
      <>
        <button
          type="button"
          onClick={async () =>
            onResult(await confirmWithReason({ title: "Reject?", confirmLabel: "Reject", reason: { label: "Reason", required: true } }))
          }
        >
          ask
        </button>
        {dialog}
      </>
    );
  }

  it("resolves with the reason text when confirmed", async () => {
    const onResult = vi.fn();
    render(<ReasonHarness onResult={onResult} />);
    fireEvent.click(screen.getByRole("button", { name: "ask" }));
    fireEvent.change(screen.getByRole("textbox", { name: "Reason" }), { target: { value: "Out of policy" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Reject" })));
    expect(onResult.mock.calls).toEqual([[{ reason: "Out of policy" }]]);
  });

  it("resolves null when cancelled", async () => {
    const onResult = vi.fn();
    render(<ReasonHarness onResult={onResult} />);
    fireEvent.click(screen.getByRole("button", { name: "ask" }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Cancel" })));
    expect(onResult.mock.calls).toEqual([[null]]);
  });
});
