import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";
import type { ModalSubmissionResult } from "./modal-context";
import { ToastProvider } from "./Toast";
import { useToast, type ToastContextValue } from "./toast-context";

type Result = ModalSubmissionResult<string>;

function setup() {
  const captured: { api?: ToastContextValue } = {};
  function Capture() {
    captured.api = useToast();
    return null;
  }
  render(
    <ToastProvider>
      <Capture />
    </ToastProvider>,
  );
  return captured.api!;
}

afterEach(() => {
  vi.useRealTimers();
});

describe("updating a toast", () => {
  it("replaces it in place and restarts its delay", () => {
    vi.useFakeTimers();
    const { toast, update } = setup();
    let id = 0;
    act(() => {
      id = toast({ message: "Saving…", pending: true });
    });
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(screen.getByRole("status")).toHaveTextContent("Saving…");
    expect(screen.queryByRole("button", { name: "Dismiss" })).not.toBeInTheDocument();

    act(() => update(id, { message: "Saved", tone: "success", durationMs: 1000 }));
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  });

  it("drops the delay it had before", () => {
    vi.useFakeTimers();
    const { toast, update } = setup();
    let id = 0;
    act(() => {
      id = toast({ message: "First", durationMs: 5000 });
    });
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    act(() => update(id, { message: "Second", durationMs: 3000 }));
    act(() => {
      vi.advanceTimersByTime(1100);
    });
    expect(screen.getByText("Second")).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.queryByText("Second")).not.toBeInTheDocument();
  });

  it("leaves a toast that is already gone alone", () => {
    const { toast, update, dismiss } = setup();
    let id = 0;
    act(() => {
      id = toast("Going");
    });
    act(() => dismiss(id));
    act(() => update(id, "Back"));
    expect(screen.queryByText("Back")).not.toBeInTheDocument();
  });
});

it("runs the action of a toast once and closes it", () => {
  const { toast } = setup();
  const undo = vi.fn();
  act(() => {
    toast({ message: "Posted", action: { label: "Undo", onClick: undo } });
  });
  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  expect(undo).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Posted")).not.toBeInTheDocument();
});

it("announces a failure as an alert", () => {
  const { toast } = setup();
  act(() => {
    toast({ message: "Could not save", tone: "danger" });
  });
  expect(screen.getByRole("alert")).toHaveTextContent("Could not save");
});

it("stacks above an open dialog", () => {
  const { toast } = setup();
  render(
    <Modal open onClose={() => {}} title="Next line">
      body
    </Modal>,
  );
  act(() => {
    toast("Posting…");
  });
  const layer = (element: HTMLElement) => Number(element.parentElement!.style.zIndex);
  expect(layer(screen.getByRole("status"))).toBeGreaterThan(layer(screen.getByRole("dialog")));
});

it("is reached with Tab from an open dialog, and gives the focus back", () => {
  const { toast } = setup();
  const undo = vi.fn();
  render(
    <Modal open onClose={() => {}} title="Next line" footer={<button type="button">Post</button>}>
      body
    </Modal>,
  );
  act(() => {
    toast({ message: "Posted", action: { label: "Undo", onClick: undo } });
  });
  const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement!, { key: "Tab", shiftKey });
  const post = screen.getByRole("button", { name: "Post" });
  const undoButton = screen.getByRole("button", { name: "Undo" });
  post.focus();
  tab();
  expect(undoButton).toHaveFocus();
  tab(true);
  expect(post).toHaveFocus();
  tab();
  screen.getByRole("button", { name: "Dismiss" }).focus();
  tab();
  expect(screen.getByRole("dialog")).toContainElement(document.activeElement as HTMLElement);
  expect(post).not.toHaveFocus();

  post.focus();
  tab();
  fireEvent.click(undoButton);
  expect(undo).toHaveBeenCalledTimes(1);
  expect(post).toHaveFocus();
});

describe("tracking a request", () => {
  it("ignores progress that is reported after the end", async () => {
    const { track } = setup();
    let report = (_message: string) => {};
    await act(async () => {
      await track<string>({
        pending: "Posting…",
        request: async (progress) => {
          report = progress;
          return { status: "rejected", error: "the year is locked" };
        },
        success: () => "Posted",
      });
    });
    act(() => report("Posting, 2 of 2…"));
    expect(screen.getByRole("alert")).toHaveTextContent("the year is locked");
  });

  it("stays a success when its message cannot be made", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const { track } = setup();
    let outcome: Result | undefined;
    await act(async () => {
      outcome = await track<string>({
        pending: "Posting…",
        request: async () => ({ status: "success", value: "2 lines" }),
        success: () => {
          throw new Error("no name");
        },
      });
    });
    expect(outcome).toEqual({ status: "success", value: "2 lines" });
    expect(screen.getByRole("status")).toHaveTextContent("Done");
    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });

  it("shows the failure when its handler throws, and passes the error on", async () => {
    const { track } = setup();
    await act(async () => {
      await expect(
        track<string>({
          pending: "Posting…",
          request: async () => ({ status: "rejected", error: "the year is locked" }),
          success: () => "Posted",
          onFailure: () => {
            throw new Error("broken handler");
          },
        }),
      ).rejects.toThrow("broken handler");
    });
    expect(screen.getByRole("alert")).toHaveTextContent("the year is locked");
  });

  it("shows progress, then the result, in one toast", async () => {
    const { track } = setup();
    const answer = Promise.withResolvers<Result>();
    const reported: { progress?: (message: string) => void; outcome?: Promise<Result> } = {};
    act(() => {
      reported.outcome = track<string>({
        pending: "Posting 2 lines…",
        request: (progress) => {
          reported.progress = progress;
          return answer.promise;
        },
        success: (value) => ({ message: `Posted ${value}`, tone: "success" }),
      });
    });
    expect(screen.getByRole("status")).toHaveTextContent("Posting 2 lines…");
    act(() => reported.progress?.("Posting 2 lines, 1 of 2…"));
    expect(screen.getByRole("status")).toHaveTextContent("1 of 2");
    await act(async () => answer.resolve({ status: "success", value: "2 lines" }));
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveTextContent("Posted 2 lines");
    await expect(reported.outcome).resolves.toEqual({ status: "success", value: "2 lines" });
  });

  it("keeps a refusal on screen with its reason", async () => {
    const { track } = setup();
    await act(async () => {
      await track<string>({
        pending: "Posting…",
        request: async () => ({ status: "rejected", error: "the line is already reconciled" }),
        success: () => "Posted",
      });
    });
    expect(screen.getByRole("alert")).toHaveTextContent("the line is already reconciled");
    expect(screen.queryByText("Posting…")).not.toBeInTheDocument();
  });

  it("says that the outcome is unknown when the request throws", async () => {
    const { track } = setup();
    let outcome: Result | undefined;
    await act(async () => {
      outcome = await track<string>({
        pending: "Posting…",
        request: async () => {
          throw new Error("connection lost");
        },
        success: () => "Posted",
      });
    });
    expect(outcome).toEqual({ status: "unknown", error: "connection lost" });
    expect(screen.getByRole("alert")).toHaveTextContent(/outcome unknown.*connection lost/i);
  });
});
