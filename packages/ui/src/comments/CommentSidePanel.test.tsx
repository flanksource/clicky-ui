import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { setCommentDraft } from "../test/comment-editor";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { CommentProvider, type CommentProviderProps } from "./CommentProvider";
import { CommentSidePanel } from "./CommentSidePanel";
import { strictAnchorResolver, useCommentContext } from "./comment-context";
import type { Comment } from "./comment-types";
import type { DropdownMenuItem } from "../overlay/DropdownMenu";

const config = {
  statuses: [
    {
      value: "open",
      label: "Open",
      unresolved: true,
      stage: "active" as const,
    },
  ],
};

const comments: Comment[] = [
  {
    id: "comment-1",
    body: "Review this amount",
    createdAt: "2026-01-01T00:00:00.000Z",
    anchor: "cell-1",
    author: { name: "Ada" },
  },
];

function TestSurface({
  scrollTo,
  renderRootDetails,
  extraAssignItems,
  contentBottom,
}: {
  scrollTo: ReturnType<typeof vi.fn>;
  renderRootDetails?: (comment: Comment) => ReactNode;
  extraAssignItems?: (comment: Comment) => DropdownMenuItem[];
  contentBottom?: number;
}) {
  const ctx = useCommentContext();
  return (
    <div>
      <div
        data-testid="comment-content"
        ref={(container) => {
          if (!container) return;
          Object.defineProperties(container, {
            scrollTop: { configurable: true, value: 0, writable: true },
            clientHeight: { configurable: true, value: 400 },
            scrollTo: { configurable: true, value: scrollTo },
          });
          container.getBoundingClientRect = () =>
            ({ top: 50, height: 400, bottom: contentBottom }) as DOMRect;
          ctx.contentRef.current = container;
        }}
      >
        <div
          ref={(anchor) => {
            if (!anchor) return;
            anchor.getBoundingClientRect = () =>
              ({ top: 250, height: 30 }) as DOMRect;
            ctx.registerAnchor("cell-1", anchor);
          }}
        />
      </div>
      <button type="button" onClick={ctx.openCommentList}>
        Open comments
      </button>
      <CommentSidePanel
        focusedAlignment="anchor"
        {...(renderRootDetails ? { renderRootDetails } : {})}
        {...(extraAssignItems ? { extraAssignItems } : {})}
      />
    </div>
  );
}

describe("CommentSidePanel anchor navigation", () => {
  it("realigns a focused comment when a nested document scrolls", () => {
    render(<CommentProvider comments={comments} config={config} resolveAnchor={strictAnchorResolver}><TestSurface scrollTo={vi.fn()} /></CommentProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    fireEvent.click(screen.getByTestId("comment-card"));
    const focused = screen.getByTestId("comment-focused-rail");
    focused.getBoundingClientRect = () => ({ top: Number.parseFloat(focused.style.top) || 0 }) as DOMRect;
    const nested = screen.getByTestId("comment-content").firstElementChild as HTMLElement;
    nested.getBoundingClientRect = () => ({ top: 150, height: 30 }) as DOMRect;
    fireEvent.scroll(nested);
    expect(focused).toHaveStyle({ top: "150px" });
  });
  it("keeps the comment list open while expanding capture context", () => {
    const scrollTo = vi.fn();
    render(
      <CommentProvider
        comments={comments}
        config={config}
        resolveAnchor={strictAnchorResolver}
      >
        <TestSurface
          scrollTo={scrollTo}
          renderRootDetails={() => (
            <details>
              <summary>Capture context</summary>
              <pre>Captured HTML</pre>
            </details>
          )}
        />
      </CommentProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    fireEvent.click(screen.getByText("Capture context"));
    expect(screen.queryByTestId("comment-all-rail")).toBeTruthy();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("scrolls and focuses a clicked thread while preserving interactive controls", () => {
    const scrollTo = vi.fn();
    render(
      <CommentProvider
        comments={comments}
        config={config}
        resolveAnchor={strictAnchorResolver}
        onReply={vi.fn()}
      >
        <TestSurface scrollTo={scrollTo} />
      </CommentProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
    expect(screen.getByTestId("comment-all-rail")).toBeInTheDocument();
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("comment-card"));
    expect(scrollTo).toHaveBeenCalledWith({ top: 188, behavior: "smooth" });
    expect(screen.getByTestId("comment-focused-rail")).toHaveStyle({
      top: "250px",
    });
    expect(screen.getByText("Review this amount")).toBeVisible();

    const focused = screen.getByTestId("comment-focused-rail");
    focused.getBoundingClientRect = () =>
      ({
        top: 12 + (Number.parseFloat(focused.style.top) || 0),
      }) as DOMRect;
    Object.defineProperty(focused, "offsetTop", {
      configurable: true,
      get: () => 12 + (Number.parseFloat(focused.style.top) || 0),
    });

    fireEvent.scroll(screen.getByTestId("comment-content"));
    expect(focused).toHaveStyle({ top: "238px" });
    fireEvent.scroll(screen.getByTestId("comment-content"));
    expect(focused).toHaveStyle({ top: "238px" });
  });

  it("does not offset the focused thread when the rail is stacked below the content", () => {
    const contentBottom = 450;
    const railTop = contentBottom + 10;
    const railRect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockReturnValue({ top: railTop, bottom: railTop + 240 } as DOMRect);
    render(
      <CommentProvider
        comments={comments}
        config={config}
        resolveAnchor={strictAnchorResolver}
        onReply={vi.fn()}
      >
        <TestSurface scrollTo={vi.fn()} contentBottom={contentBottom} />
      </CommentProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    fireEvent.click(screen.getByTestId("comment-card"));
    expect(screen.getByTestId("comment-focused-rail").style.top).toBe("");
    railRect.mockRestore();
  });

  it("keeps comments with no exact registered anchor visible but unavailable", () => {
    const scrollTo = vi.fn();
    render(
      <CommentProvider
        comments={[
          ...comments,
          {
            id: "comment-2",
            body: "Legacy comment",
            createdAt: "2026-01-02T00:00:00.000Z",
            anchor: "cell-2",
            author: { name: "Bo" },
          },
        ]}
        config={config}
        resolveAnchor={strictAnchorResolver}
        onReply={vi.fn()}
      >
        <TestSurface scrollTo={scrollTo} />
      </CommentProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    expect(screen.getByText("cell-2 · Unavailable")).toBeVisible();
    fireEvent.click(screen.getAllByTestId("comment-card")[1]);
    expect(scrollTo).not.toHaveBeenCalled();
    expect(screen.getByTestId("comment-all-rail")).toBeVisible();
  });

  it("collapses cards outside the focused thread", () => {
    render(
      <CommentProvider
        comments={comments}
        config={config}
        resolveAnchor={strictAnchorResolver}
        onReply={vi.fn()}
      >
        <TestSurface scrollTo={vi.fn()} />
      </CommentProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    expect(screen.getByTestId("comment-card")).toHaveAttribute(
      "role",
      "button",
    );

    fireEvent.click(screen.getByTestId("comment-card"));
    expect(screen.getByTestId("comment-card")).not.toHaveAttribute("role");

    fireEvent.click(screen.getByRole("button", { name: "All comments (1)" }));
    expect(screen.getByTestId("comment-card")).toHaveAttribute(
      "role",
      "button",
    );
  });

  it("exposes a direct reply while distinguishing a new root comment", async () => {
    const onReply = vi.fn().mockResolvedValue(undefined);
    render(
      <CommentProvider
        comments={comments}
        config={config}
        resolveAnchor={strictAnchorResolver}
        onReply={onReply}
        onCreate={vi.fn()}
      >
        <TestSurface scrollTo={vi.fn()} />
      </CommentProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    fireEvent.click(screen.getByTestId("comment-card"));

    expect(screen.getByRole("button", { name: "Reply" })).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Add another top-level comment…" }),
    ).toBeVisible();
    expect(
      screen.queryByTestId("comment-compose-input"),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reply" }));
    setCommentDraft(screen.getByRole("textbox", { name: "Write a reply…" }), "Compare the render cost.");
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(onReply).toHaveBeenCalledWith({
        parentId: "comment-1",
        body: "Compare the render cost.",
        anchor: "cell-1",
      });
    });
  });

  it("renders an agent reply in the focused rail even though replies carry no anchor", () => {
    const reply: Comment = {
      id: "reply-1",
      body: "Done — the cell now renders a checkmark.",
      createdAt: "2026-01-01T01:00:00.000Z",
      parentId: "comment-1",
      author: { name: "Claude Code", kind: "agent" },
    };
    render(
      <CommentProvider
        comments={[...comments, reply]}
        config={config}
        resolveAnchor={strictAnchorResolver}
        onReply={vi.fn()}
      >
        <TestSurface scrollTo={vi.fn()} />
      </CommentProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    fireEvent.click(screen.getAllByTestId("comment-card")[0]);

    const focused = screen.getByTestId("comment-focused-rail");
    expect(focused).toHaveTextContent("Claude Code");
    expect(focused).toHaveTextContent(reply.body);
  });

  it("opens straight into the comment list when seeded with a rail mode", () => {
    render(
      <CommentProvider
        comments={comments}
        config={config}
        resolveAnchor={strictAnchorResolver}
        initialRailMode="all"
        onReply={vi.fn()}
      >
        <TestSurface scrollTo={vi.fn()} />
      </CommentProvider>,
    );

    expect(screen.getByTestId("comment-all-rail")).toBeInTheDocument();
    expect(screen.getByText("Review this amount")).toBeVisible();
  });

  it("shows open, resolved, and closed threads as separate stages", () => {
    const statusConfig = {
      statuses: [
        {
          value: "open",
          label: "Open",
          unresolved: true,
          stage: "active" as const,
        },
        {
          value: "resolved",
          label: "Resolved",
          stage: "resolved" as const,
        },
        {
          value: "closed",
          label: "Closed",
          stage: "closed" as const,
        },
      ],
    };
    const mixed: Comment[] = [
      {
        id: "c-open",
        body: "Still open",
        createdAt: "2026-01-01T00:00:00.000Z",
        anchor: "cell-1",
        status: "open",
        author: { name: "Ada" },
      },
      {
        id: "c-done",
        body: "Already resolved",
        createdAt: "2026-01-02T00:00:00.000Z",
        anchor: "cell-1",
        status: "resolved",
        author: { name: "Bo" },
      },
      {
        id: "c-closed",
        body: "Human approved",
        createdAt: "2026-01-03T00:00:00.000Z",
        anchor: "cell-1",
        status: "closed",
        author: { name: "Cy" },
      },
    ];
    render(
      <CommentProvider
        comments={mixed}
        config={statusConfig}
        resolveAnchor={strictAnchorResolver}
        initialRailMode="all"
        onReply={vi.fn()}
      >
        <TestSurface scrollTo={vi.fn()} />
      </CommentProvider>,
    );

    expect(screen.getByText("Still open")).toBeVisible();
    expect(screen.queryByText("Already resolved")).not.toBeInTheDocument();
    expect(screen.queryByText("Human approved")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Resolved (1)" }));
    expect(screen.getByText("Already resolved")).toBeVisible();
    expect(screen.queryByText("Still open")).not.toBeInTheDocument();
    expect(screen.queryByText("Human approved")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Closed (1)" }));
    expect(screen.getByText("Human approved")).toBeVisible();
    expect(screen.queryByText("Already resolved")).not.toBeInTheDocument();
  });

  describe("acknowledge and assign", () => {
    const agent = { id: "claude", name: "Claude", kind: "agent" as const };
    const assignable = { ...config, assignees: [agent] };

    function openRail(
      props: Partial<CommentProviderProps> = {},
      panelProps: {
        extraAssignItems?: (comment: Comment) => DropdownMenuItem[];
      } = {},
    ) {
      render(
        <CommentProvider
          comments={comments}
          config={assignable}
          resolveAnchor={strictAnchorResolver}
          {...props}
        >
          <TestSurface scrollTo={vi.fn()} {...panelProps} />
        </CommentProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    }

    it("acknowledges a thread from the all-comments rail by its id", () => {
      const onAcknowledge = vi.fn();
      openRail({ onAcknowledge });

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Acknowledge" }));

      expect(onAcknowledge).toHaveBeenCalledWith("comment-1");
    });

    it("assigns a thread to a configured agent by its id", () => {
      const onAssign = vi.fn();
      openRail({ onAssign });

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Assign…" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Claude" }));

      expect(onAssign).toHaveBeenCalledWith("comment-1", agent);
    });

    it.each([
      ["all-comments rail", false],
      ["focused thread", true],
    ])("forwards the extra assign items to the %s", (_view, focused) => {
      const runAgent = vi.fn();
      openRail(
        { onAssign: vi.fn() },
        {
          extraAssignItems: (comment) => [
            { label: `Run agent on ${comment.id}`, onSelect: runAgent },
          ],
        },
      );
      if (focused) fireEvent.click(screen.getByTestId("comment-card"));

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));
      fireEvent.click(screen.getByRole("menuitem", { name: "Assign…" }));
      fireEvent.click(
        screen.getByRole("menuitem", { name: "Run agent on comment-1" }),
      );

      expect(runAgent).toHaveBeenCalledTimes(1);
    });

    it("keeps both actions available in the focused thread", () => {
      const onAcknowledge = vi.fn();
      openRail({ onAcknowledge, onAssign: vi.fn() });
      fireEvent.click(screen.getByTestId("comment-card"));

      fireEvent.click(screen.getByRole("button", { name: "Comment actions" }));

      expect(
        screen.getAllByRole("menuitem").map((item) => item.textContent),
      ).toEqual(["Acknowledge", "Assign…", "Maximise"]);
    });
  });

  describe("drift list", () => {
    const thread = (id: string, anchor: string): Comment => ({ id, body: `Thread ${id}`, createdAt: "2026-01-01T00:00:00.000Z", anchor, author: { name: "Ada" } });
    const drifted = [thread("p-old", "r:outdated"), thread("p-dup", "r:ambiguous"), thread("e-gone", "e:orphaned"), thread("e-moved", "e:moved"), thread("fine", "r:matched")];
    const drift = {
      "r:outdated": { state: "outdated" as const, note: "The lines this was written on have changed or been removed." },
      "r:ambiguous": { state: "ambiguous" as const },
      "e:orphaned": { state: "orphaned" as const },
      "e:moved": { state: "moved" as const },
    };
    const anchorLabels = { "r:outdated": "Lines 7–8", "r:ambiguous": "Line 10", "e:orphaned": "Pay button", "e:moved": "Total row", "r:matched": "Line 1" };

    function Opener() {
      const ctx = useCommentContext();
      return (
        <button type="button" onClick={ctx.openCommentList}>
          Open comments
        </button>
      );
    }

    function panel(props: Partial<React.ComponentProps<typeof CommentSidePanel>> = {}) {
      render(
        <CommentProvider comments={drifted} config={config} resolveAnchor={strictAnchorResolver}>
          <Opener />
          <CommentSidePanel anchorLabels={anchorLabels} {...props} />
        </CommentProvider>,
      );
      fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    }

    it("lists patch outdated and ambiguous threads with orphaned and moved element threads in one list, and keeps every thread in the feed", () => {
      panel({ drift });
      const list = within(screen.getByRole("region", { name: "Comments needing re-anchoring" }));
      expect({
        lists: document.querySelectorAll("[data-drift-list]").length,
        rows: [...document.querySelectorAll<HTMLElement>("[data-drift-item]")].map((row) => [row.dataset.driftItem, within(row).getByText(/^(Outdated|Ambiguous|Orphaned|Moved)$/).textContent]),
        labels: ["Lines 7–8", "Line 10", "Pay button", "Total row"].map((label) => list.getByText(label).textContent),
        feed: screen.getAllByTestId("comment-feed-item").length,
      }).toEqual({
        lists: 1,
        rows: [
          ["r:outdated", "Outdated"],
          ["r:ambiguous", "Ambiguous"],
          ["e:orphaned", "Orphaned"],
          ["e:moved", "Moved"],
        ],
        labels: ["Lines 7–8", "Line 10", "Pay button", "Total row"],
        feed: 5,
      });
    });

    it("shows no drift list when no anchor has drifted", () => {
      panel();
      expect(document.querySelector("[data-drift-list]")).toBeNull();
    });

    it("offers Re-anchor only when the host can retarget, and then picks before calling onRetarget(id, anchor)", async () => {
      panel({ drift });
      const without = screen.queryAllByRole("button", { name: "Re-anchor" }).length;
      cleanup();
      const pickAnchor = vi.fn(async () => ({ anchor: "e:new" }));
      const onRetarget = vi.fn();
      panel({ drift, pickAnchor, onRetarget });
      const row = document.querySelector<HTMLElement>('[data-drift-item="e:orphaned"]')!;
      fireEvent.click(within(row).getByRole("button", { name: "Re-anchor" }));
      await waitFor(() => expect(onRetarget).toHaveBeenCalled());
      expect({ without, picked: pickAnchor.mock.calls, retargeted: onRetarget.mock.calls }).toEqual({
        without: 0,
        picked: [["e:orphaned"]],
        retargeted: [["e-gone", "e:new"]],
      });
    });

    it("refuses onRetarget without a way to pick", () => {
      expect(() => panel({ drift, onRetarget: vi.fn() })).toThrow(/pickAnchor/);
    });

  });

  it("pins the rail header outside the anchor-offset box", () => {
    render(
      <CommentProvider
        comments={comments}
        config={config}
        resolveAnchor={strictAnchorResolver}
        onReply={vi.fn()}
      >
        <TestSurface scrollTo={vi.fn()} />
      </CommentProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Open comments" }));
    fireEvent.click(screen.getByTestId("comment-card"));

    const header = screen.getByTestId("comment-rail-header");
    expect(header).toHaveClass("sticky");
    expect(screen.getByTestId("comment-focused-rail").contains(header)).toBe(
      false,
    );
    expect(screen.getByTestId("comment-side-panel").contains(header)).toBe(
      true,
    );
  });
});

describe("CommentSidePanel loading and error", () => {
  function renderPanel(extra: Partial<CommentProviderProps> = {}, list: Comment[] = []) {
    return render(
      <CommentProvider comments={list} config={config} initialRailMode="all" {...extra}>
        <CommentSidePanel />
      </CommentProvider>,
    );
  }

  it("shows a loading status instead of the empty message while comments load", () => {
    renderPanel({ loading: true });
    expect(screen.getByRole("status")).toHaveTextContent("Loading comments");
    expect(screen.queryByText("No open comments.")).toBeNull();
  });

  it("renders the panel for a loading document even though the rail is closed and empty", () => {
    renderPanel({ loading: true, initialRailMode: "closed" });
    expect(screen.getByTestId("comment-side-panel")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Loading comments");
  });

  it("announces a failed fetch with its message and offers retry when onRetry is given", () => {
    const onRetry = vi.fn();
    renderPanel({ error: new Error("GET /comments failed with 503"), onRetry });
    expect(screen.getByRole("alert")).toHaveTextContent("GET /comments failed with 503");
    expect(screen.queryByText("No open comments.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("accepts the error as text and omits Retry without onRetry", () => {
    renderPanel({ error: "Comments are unavailable", initialRailMode: "closed" });
    expect(screen.getByRole("alert")).toHaveTextContent("Comments are unavailable");
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("keeps showing loaded comments next to an error from a failed refresh", () => {
    renderPanel({ error: "Refresh failed" }, comments);
    expect(screen.getByRole("alert")).toHaveTextContent("Refresh failed");
    expect(screen.getByTestId("comment-all-rail")).toBeInTheDocument();
  });

  it("shows neither status nor alert when nothing is loading or failed", () => {
    renderPanel({}, comments);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
