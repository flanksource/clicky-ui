import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CommentCard } from "./CommentCard";
import { CommentProvider } from "./CommentProvider";
import { sampleProposal } from "./comment-fixtures";
import { AgentIdentityProvider } from "../data/chat/AgentIdentity";
import {
  DEFAULT_COMMENT_STATUSES,
  type Comment,
  type CommentConfig,
} from "./comment-types";

const config: CommentConfig = { statuses: DEFAULT_COMMENT_STATUSES };

const root: Comment = {
  id: "r1",
  body: "needs review",
  createdAt: "2026-01-01T00:00:00.000Z",
  status: "open",
  author: { name: "Ada" },
};

describe("CommentCard", () => {
  const agent = { id: "claude:s-1", name: "claude-opus-5-5", kind: "agent" as const };
  const handedOff = (agentRun: NonNullable<Comment["agentRun"]>): Comment => ({ ...root, status: "in_progress", assignee: agent, agentRun });
  const REQUESTED = "2026-01-01T00:01:00.000Z";

  it("shows the delivered session's name as a mention instead of its launch target label", () => {
    render(
      <AgentIdentityProvider identities={{ "session-review": { sessionName: "Product review" } }}>
        <CommentCard comment={handedOff({ requestedAt: REQUESTED, state: "sent", sessionId: "session-review", target: { label: "New editor-comments session" } })} config={config} />
      </AgentIdentityProvider>,
    );
    expect(screen.getByTestId("agent-delivery")).toHaveTextContent("@Product review");
    expect(screen.queryByText("New editor-comments session")).not.toBeInTheDocument();
  });

  it.each([
    { name: "links to the session where the host opens it", identity: { sessionName: "Product review", href: "/sessions/session-review" }, want: ["A", "/sessions/session-review", "Open session @Product review"] },
    { name: "stays plain text when the host gives the session no link", identity: { sessionName: "Product review" }, want: ["SPAN", null, null] },
  ])("$name", ({ identity, want }) => {
    render(
      <AgentIdentityProvider identities={{ "session-review": identity }}>
        <CommentCard comment={handedOff({ requestedAt: REQUESTED, state: "queued", sessionId: "session-review" })} config={config} />
      </AgentIdentityProvider>,
    );
    const chip = screen.getByTestId("agent-delivery");
    expect([chip.tagName, chip.getAttribute("href"), chip.getAttribute("aria-label")]).toEqual(want);
  });

  it.each([
    { run: { requestedAt: REQUESTED, state: "queued" as const }, stage: "queued", tick: "Queued" },
    { run: { requestedAt: REQUESTED, state: "sent" as const }, stage: "sent", tick: "Sent" },
    { run: { requestedAt: REQUESTED, state: "sent" as const, repliedAt: "2026-01-01T00:02:00.000Z" }, stage: "replied", tick: "Replied" },
    { run: { requestedAt: REQUESTED, state: "error" as const, error: "session gone" }, stage: "failed", tick: "Hand-off failed" },
  ])("shows where an agent's thread went with a $stage tick", ({ run, stage, tick }) => {
    render(<CommentCard comment={handedOff({ ...run, target: { label: "Fix header" } })} config={config} />);
    const chip = screen.getByTestId("agent-delivery");
    expect([chip.getAttribute("data-delivery"), chip.textContent, screen.getByLabelText(tick) !== null]).toEqual([stage, "Fix header", true]);
  });

  it("keeps the plain assignee chip for an agent holding a thread without a hand-off", () => {
    render(<CommentCard comment={{ ...root, status: "in_progress", assignee: agent }} config={config} />);
    expect([screen.queryByTestId("agent-delivery"), screen.getByText("Assigned to claude-opus-5-5") !== null]).toEqual([null, true]);
  });

  it("retains the optimistic body without a separate sending label", () => {
    render(<CommentCard comment={{ ...root, submission: { state: "sending" } }} config={config} />);
    expect(screen.getByText(root.body)).toBeVisible();
    expect(screen.queryByText("Sending…")).not.toBeInTheDocument();
  });

  it.each([
    ["positive", "Positive rating"],
    ["negative", "Negative rating"],
  ] as const)(
    "renders a %s rating on a rating-only comment",
    (rating, label) => {
      render(
        <CommentCard
          comment={{ ...root, body: "", rating }}
          config={config}
          defaultExpanded
        />,
      );

      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.queryByTestId("comment-markdown")).not.toBeInTheDocument();
    },
  );

  it("expands from the collapsed preview on click", () => {
    render(<CommentCard comment={root} config={config} />);
    fireEvent.click(screen.getByTestId("comment-card"));
    expect(screen.getByText("Ada")).toBeInTheDocument();
  });

  it("resolves an open root from the actions menu", () => {
    const onUpdateStatus = vi.fn();
    render(
      <CommentCard
        comment={root}
        config={config}
        defaultExpanded
        onUpdateStatus={onUpdateStatus}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resolve" }));
    expect(onUpdateStatus).toHaveBeenCalledWith("resolved");
  });

  it("offers both Close and Resolve for an open root", () => {
    const onClose = vi.fn();
    const onUpdateStatus = vi.fn();
    render(
      <CommentCard
        comment={root}
        config={config}
        defaultExpanded
        onClose={onClose}
        onUpdateStatus={onUpdateStatus}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual(["Resolve", "Close"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onUpdateStatus).not.toHaveBeenCalled();
  });

  it.each(["open", "in_progress", "resolved"])(
    "closes a %s root from the expanded header",
    (status) => {
      const onClose = vi.fn();
      const onUpdateStatus = vi.fn();
      render(
        <CommentCard
          comment={{ ...root, status }}
          config={config}
          defaultExpanded
          onClose={onClose}
          onUpdateStatus={onUpdateStatus}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Close comment" }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onUpdateStatus).not.toHaveBeenCalled();
    },
  );

  it("reopens a closed root from the expanded header", () => {
    const onUpdateStatus = vi.fn();
    render(
      <CommentCard
        comment={{ ...root, status: "closed" }}
        config={config}
        defaultExpanded
        onUpdateStatus={onUpdateStatus}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Reopen comment" }));
    expect(onUpdateStatus).toHaveBeenCalledWith("open");
  });

  it("omits the header shortcut for replies and when no lifecycle callback exists", () => {
    const { rerender } = render(
      <CommentCard
        comment={{ ...root, parentId: "thread" }}
        config={config}
        defaultExpanded
        onClose={vi.fn()}
        onUpdateStatus={vi.fn()}
      />,
    );
    expect(screen.queryByRole("button", { name: "Close comment" })).toBeNull();

    rerender(<CommentCard comment={root} config={config} defaultExpanded />);
    expect(screen.queryByRole("button", { name: "Close comment" })).toBeNull();
  });

  it("reports a close failure from the header", async () => {
    render(
      <CommentCard
        comment={root}
        config={config}
        defaultExpanded
        onClose={vi.fn().mockRejectedValue(new Error("close failed"))}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Close comment" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Couldn't close comment: close failed",
      ),
    );
  });

  it("offers a human close action only for a resolved root", () => {
    const onClose = vi.fn();
    const onUpdateStatus = vi.fn();
    render(
      <CommentCard
        comment={{ ...root, status: "resolved" }}
        config={config}
        defaultExpanded
        onClose={onClose}
        onUpdateStatus={onUpdateStatus}
      />,
    );

    expect(screen.getByText("Resolved")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual(["Close", "Reopen"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onUpdateStatus).not.toHaveBeenCalled();
  });

  it("renders human closure attribution and never offers close twice", () => {
    render(
      <CommentCard
        comment={{
          ...root,
          status: "closed",
          closedAt: "2026-01-02T00:00:00.000Z",
          closedBy: { name: "Bo", kind: "user" },
        }}
        config={config}
        defaultExpanded
        onClose={vi.fn()}
        onUpdateStatus={vi.fn()}
      />,
    );

    expect(screen.getByText("Closed by Bo")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    expect(screen.queryByRole("menuitem", { name: "Close" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Reopen" })).toBeVisible();
  });

  it("resolves an open root from the collapsed actions menu without expanding", () => {
    const onUpdateStatus = vi.fn();
    render(
      <CommentCard
        comment={root}
        config={config}
        onUpdateStatus={onUpdateStatus}
        onReply={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resolve" }));

    expect(onUpdateStatus).toHaveBeenCalledWith("resolved");
    expect(
      screen.queryByRole("button", { name: "Reply" }),
    ).not.toBeInTheDocument();
  });

  it("closes an open root from the collapsed menu without expanding", () => {
    const onClose = vi.fn();
    render(<CommentCard comment={root} config={config} onClose={onClose} />);

    expect(screen.queryByRole("button", { name: "Close comment" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Close" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("comment-card")).toHaveAttribute(
      "data-comment-id",
      root.id,
    );
    expect(screen.queryByRole("button", { name: "Reply" })).toBeNull();
  });

  it("closes an open root when closed is the configured completion status", () => {
    const onUpdateStatus = vi.fn();
    render(
      <CommentCard
        comment={root}
        config={{
          statuses: [
            {
              value: "open",
              label: "Open",
              unresolved: true,
              stage: "active",
            },
            { value: "closed", label: "Closed", stage: "resolved" },
          ],
        }}
        onUpdateStatus={onUpdateStatus}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resolve" }));

    expect(onUpdateStatus).toHaveBeenCalledWith("closed");
  });

  it.each(["resolved", "closed"])(
    "does not offer a resolve action for a %s root",
    (status) => {
      render(
        <CommentCard
          comment={{ ...root, status }}
          config={config}
          onUpdateStatus={vi.fn()}
        />,
      );

      expect(
        screen.queryByRole("button", { name: "Resolve comment" }),
      ).not.toBeInTheDocument();
    },
  );

  it.each(["resolved", "closed"])(
    "reopens a %s root to the first unresolved status",
    (status) => {
      const onUpdateStatus = vi.fn();
      render(
        <CommentCard
          comment={{ ...root, status }}
          config={config}
          defaultExpanded
          onUpdateStatus={onUpdateStatus}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Reopen" }));

      expect(onUpdateStatus).toHaveBeenCalledWith("open");
    },
  );

  it("shows a status update error when resolving fails", async () => {
    render(
      <CommentCard
        comment={root}
        config={config}
        defaultExpanded
        onUpdateStatus={vi.fn().mockRejectedValue(new Error("resolve failed"))}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resolve" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Couldn't update comment: resolve failed",
      ),
    );
  });

  it("shows a status update error when collapsed resolving fails", async () => {
    render(
      <CommentCard
        comment={root}
        config={config}
        onUpdateStatus={vi.fn().mockRejectedValue(new Error("resolve failed"))}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Resolve" }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Couldn't update comment: resolve failed",
      ),
    );
  });

  it("orders the root actions as Delete, Resolve, Copy, Maximise", async () => {
    render(
      <CommentCard
        comment={root}
        config={config}
        defaultExpanded
        onUpdateStatus={vi.fn()}
        onDelete={vi.fn()}
        onCopy={vi.fn()}
        onMaximize={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));

    await waitFor(() =>
      expect(screen.getAllByRole("menuitem")).toHaveLength(4),
    );
    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual(["Delete", "Resolve", "Copy", "Maximise"]);
  });

  it("invokes onDelete from the actions menu", () => {
    const onDelete = vi.fn();
    render(
      <CommentCard
        comment={root}
        config={config}
        defaultExpanded
        onDelete={onDelete}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  describe("acknowledge and assign", () => {
    const claude = { id: "claude", name: "Claude", kind: "agent" as const };
    const codex = { id: "codex", name: "Codex", kind: "agent" as const };
    const you = { id: "you", name: "You", kind: "user" as const };
    const assignable: CommentConfig = {
      statuses: DEFAULT_COMMENT_STATUSES,
      assignees: [you, claude, codex],
    };
    const held: Comment = {
      ...root,
      status: "in_progress",
      assignee: { name: "Claude", kind: "agent" },
      acknowledgedBy: { name: "Claude", kind: "agent" },
      acknowledgedAt: "2026-01-02T00:00:00.000Z",
    };
    const menuLabels = () =>
      screen.getAllByRole("menuitem").map((item) => item.textContent);

    it("shows who holds an in-progress root on its status chip", () => {
      render(<CommentCard comment={held} config={config} defaultExpanded />);

      expect(screen.getByText("Assigned to Claude")).toBeVisible();
      expect(screen.queryByText("In progress")).toBeNull();
    });

    it.each([
      ["a user", { name: "Bo", kind: "user" as const }],
      ["an agent", { name: "Claude", kind: "agent" as const }],
    ])("names the assignee on the chip when %s holds it", (_kind, assignee) => {
      render(
        <CommentCard
          comment={{ ...held, assignee }}
          config={config}
          defaultExpanded
        />,
      );

      expect(screen.getByText(`Assigned to ${assignee.name}`)).toBeVisible();
    });

    it("falls back to the plain status once the root is resolved", () => {
      render(
        <CommentCard
          comment={{ ...held, status: "resolved" }}
          config={config}
          defaultExpanded
        />,
      );

      expect(screen.getByText("Resolved")).toBeVisible();
      expect(screen.queryByText("Assigned to Claude")).toBeNull();
    });

    it.each([
      ["expanded", true],
      ["collapsed", false],
    ])("acknowledges an open root from the %s menu", (_mode, expanded) => {
      const onAcknowledge = vi.fn();
      render(
        <CommentCard
          comment={root}
          config={config}
          defaultExpanded={expanded}
          onAcknowledge={onAcknowledge}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Acknowledge" }));

      expect(onAcknowledge).toHaveBeenCalledTimes(1);
    });

    it.each([
      ["held by someone", held],
      ["resolved", { ...root, status: "resolved" }],
      ["closed", { ...root, status: "closed" }],
    ])("does not offer Acknowledge on a root that is %s", (_why, comment) => {
      render(
        <CommentCard
          comment={comment}
          config={config}
          defaultExpanded
          onAcknowledge={vi.fn()}
          onUpdateStatus={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      expect(screen.queryByRole("menuitem", { name: "Acknowledge" })).toBeNull();
    });

    it("never offers Acknowledge or Assign on a reply", () => {
      render(
        <CommentCard
          comment={{ ...root, parentId: "thread" }}
          config={assignable}
          defaultExpanded
          onAcknowledge={vi.fn()}
          onAssign={vi.fn()}
          onCopy={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      expect(menuLabels()).toEqual(["Copy"]);
    });

    it("assigns to a configured person or agent from the Assign submenu", () => {
      const onAssign = vi.fn();
      render(
        <CommentCard
          comment={root}
          config={assignable}
          defaultExpanded
          onAssign={onAssign}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Assign…" }));
      expect(menuLabels()).toEqual(["Assign…", "You", "Claude", "Codex"]);
      fireEvent.click(screen.getByRole("menuitem", { name: "Codex" }));

      expect(onAssign).toHaveBeenCalledWith(codex);
    });

    it("disables the current assignee and offers Unassign", () => {
      const onAssign = vi.fn();
      render(
        <CommentCard
          comment={held}
          config={assignable}
          defaultExpanded
          onAssign={onAssign}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Assign…" }));

      expect(screen.getByRole("menuitem", { name: "Claude" })).toBeDisabled();
      expect(screen.getByRole("menuitem", { name: "Codex" })).toBeEnabled();
      fireEvent.click(screen.getByRole("menuitem", { name: "Unassign" }));
      expect(onAssign).toHaveBeenCalledWith(null);
    });

    it("omits Assign when nothing can be assigned and nothing extends it", () => {
      render(
        <CommentCard
          comment={root}
          config={config}
          defaultExpanded
          onAssign={vi.fn()}
          onUpdateStatus={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      expect(menuLabels()).toEqual(["Resolve"]);
    });

    it("appends the caller's extra items to the Assign submenu", () => {
      const runAgent = vi.fn();
      const extraAssignItems = vi.fn((comment: Comment) => [
        { label: `Run agent on ${comment.id}`, onSelect: runAgent },
      ]);
      render(
        <CommentCard
          comment={root}
          config={assignable}
          defaultExpanded
          onAssign={vi.fn()}
          extraAssignItems={extraAssignItems}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Assign…" }));
      expect(menuLabels()).toEqual([
        "Assign…",
        "You",
        "Claude",
        "Codex",
        "Run agent on r1",
      ]);
      fireEvent.click(
        screen.getByRole("menuitem", { name: "Run agent on r1" }),
      );

      expect(runAgent).toHaveBeenCalledTimes(1);
    });

    it("offers the extra items alone when no assignment callback exists", () => {
      render(
        <CommentCard
          comment={root}
          config={config}
          defaultExpanded
          extraAssignItems={() => [{ label: "Run agent", onSelect: vi.fn() }]}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Assign…" }));
      expect(menuLabels()).toEqual(["Assign…", "Run agent"]);
    });

    it("orders the root actions Delete, Acknowledge, Assign, Resolve, Copy, Maximise", () => {
      render(
        <CommentCard
          comment={root}
          config={assignable}
          defaultExpanded
          onDelete={vi.fn()}
          onAcknowledge={vi.fn()}
          onAssign={vi.fn()}
          onUpdateStatus={vi.fn()}
          onCopy={vi.fn()}
          onMaximize={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      expect(menuLabels()).toEqual([
        "Delete",
        "Acknowledge",
        "Assign…",
        "Resolve",
        "Copy",
        "Maximise",
      ]);
    });

    it.each([
      ["acknowledge", "Acknowledge", { onAcknowledge: "x" }],
      ["assign", "Claude", { onAssign: "x" }],
    ])("reports a failed %s", async (verb, item, which) => {
      const failure = vi.fn().mockRejectedValue(new Error("held elsewhere"));
      render(
        <CommentCard
          comment={root}
          config={assignable}
          defaultExpanded
          {...("onAcknowledge" in which ? { onAcknowledge: failure } : {})}
          {...("onAssign" in which ? { onAssign: failure } : {})}
        />,
      );

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      if (verb === "assign") {
        fireEvent.click(screen.getByRole("menuitem", { name: "Assign…" }));
      }
      fireEvent.click(screen.getByRole("menuitem", { name: item }));

      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent(
          `Couldn't ${verb} comment: held elsewhere`,
        ),
      );
    });
  });

  it("toggles a checklist item", () => {
    const onChecklistToggle = vi.fn();
    const withChecklist: Comment = {
      ...root,
      checklist: [{ label: "Verify totals", status: "open" }],
    };
    render(
      <CommentCard
        comment={withChecklist}
        config={config}
        defaultExpanded
        onChecklistToggle={onChecklistToggle}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Verify totals" }));
    expect(onChecklistToggle).toHaveBeenCalledWith(0);
  });

  describe("proposal replies", () => {
    const reply: Comment = {
      id: "r1-p",
      parentId: "r1",
      body: "Here is a fix.",
      createdAt: "2026-01-01T00:05:00.000Z",
      author: agent,
      proposal: sampleProposal,
    };

    it.each([
      { name: "expanded", props: { defaultExpanded: true } },
      { name: "collapsed", props: {} },
    ])("renders the proposal under a $name reply", ({ props }) => {
      render(<CommentCard comment={reply} config={config} {...props} />);
      expect(screen.getByTestId("proposal-card")).toHaveAttribute("data-proposal-state", "proposed");
      expect(screen.getByText("src/rollup/currency.ts")).toBeInTheDocument();
    });

    it("renders no proposal for a reply without one", () => {
      const { proposal: _omitted, ...plain } = reply;
      render(<CommentCard comment={plain} config={config} defaultExpanded />);
      expect(screen.queryByTestId("proposal-card")).not.toBeInTheDocument();
    });

    it("acts through the provider's proposal callbacks with the reply's id, and stays read-only without them", async () => {
      const onApplyProposal = vi.fn();
      const { unmount } = render(
        <CommentProvider comments={[reply]} config={config} onApplyProposal={onApplyProposal}>
          <CommentCard comment={reply} config={config} defaultExpanded />
        </CommentProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Apply" }));
      await waitFor(() => expect(onApplyProposal).toHaveBeenCalledWith("r1-p", "apply"));
      unmount();

      render(<CommentCard comment={reply} config={config} defaultExpanded />);
      expect(screen.queryByRole("button", { name: "Apply" })).not.toBeInTheDocument();
    });
  });
});
