import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ToolCall } from "./ToolCall";
import type { DynamicToolUIPart } from "./types";

const asking = {
  type: "dynamic-tool",
  toolName: "ask_user",
  toolCallId: "call-ask",
  state: "approval-requested",
  approval: { id: "approval-ask" },
  input: {
    questions: [
      { text: "Which account?", context: "Two match", options: ["Current", "Savings"] },
      { text: "Why now?" },
    ],
  },
} as DynamicToolUIPart;

describe("ToolCall questions", () => {
  it("keeps question IDs that match inherited properties as answer keys", async () => {
    const onApprove = vi.fn();
    const questions = [
      { id: "constructor", text: "Which account?", options: ["Savings"] },
      { id: "__proto__", text: "Why now?" },
    ];
    render(<ToolCall part={{ ...asking, input: { questions } } as DynamicToolUIPart} onApprove={onApprove} />);

    const send = screen.getByRole("button", { name: "Send answer" });
    fireEvent.click(screen.getByLabelText("Savings"));
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Why now? answer"), { target: { value: "Month end" } });
    fireEvent.click(send);

    await waitFor(() =>
      expect(onApprove).toHaveBeenCalledExactlyOnceWith("approval-ask", true, undefined, {
        answers: { constructor: "Savings", ["__proto__"]: "Month end" },
      }),
    );
  });

  it("answers a pending question instead of approving it", async () => {
    const onApprove = vi.fn();
    render(<ToolCall part={asking} onApprove={onApprove} />);

    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
    expect(screen.getAllByText(/Which account\?/)).toHaveLength(1);
    expect(screen.getByText(/Two match/)).toBeInTheDocument();
    const send = screen.getByRole("button", { name: "Send answer" });
    expect(send).toBeDisabled();

    fireEvent.click(screen.getByLabelText("Savings"));
    fireEvent.change(screen.getByLabelText("Why now? answer"), { target: { value: "Month end" } });
    fireEvent.click(send);

    await waitFor(() =>
      expect(onApprove).toHaveBeenCalledExactlyOnceWith("approval-ask", true, undefined, {
        answers: { "1": "Savings", "2": "Month end" },
      }),
    );
  });

  it("takes an answer that is not one of the options", async () => {
    const onApprove = vi.fn();
    render(
      <ToolCall
        part={{ ...asking, input: { questions: [{ text: "Which account?", options: ["Current"] }] } } as DynamicToolUIPart}
        onApprove={onApprove}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Which account\? other answer/), { target: { value: "Joint" } });
    fireEvent.click(screen.getByRole("button", { name: "Send answer" }));

    await waitFor(() =>
      expect(onApprove).toHaveBeenCalledExactlyOnceWith("approval-ask", true, undefined, { answers: { "1": "Joint" } }),
    );
  });

  it.each([
    { first: "shared", second: "shared" },
    { first: "2", second: undefined },
  ])("keeps approval controls for colliding question IDs $first and $second", ({ first, second }) => {
    const questions = [{ id: first, text: "Account?" }, { id: second, text: "Reason?" }];
    render(<ToolCall part={{ ...asking, input: { questions } } as DynamicToolUIPart} onApprove={vi.fn()} />);

    expect(screen.queryByRole("button", { name: "Send answer" })).toBeNull();
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Deny" })).toBeInTheDocument();
  });

  it("falls back to approve and deny when the questions cannot be read", () => {
    render(<ToolCall part={{ ...asking, input: {} } as DynamicToolUIPart} onApprove={vi.fn()} />);

    expect(screen.getByRole("button", { name: "Deny" })).toBeInTheDocument();
  });
});
