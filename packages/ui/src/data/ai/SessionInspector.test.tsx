import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SessionInspector } from "./SessionInspector";
import { INSPECTOR_SESSION } from "./SessionViewer.fixtures";

describe("SessionInspector", () => {
  it("starts a long transcript at the newest ten messages", () => {
    const messages = Array.from({ length: 25 }, (_, index) => ({
      id: `message-${index}`,
      role: "assistant" as const,
      parts: [{ type: "text" as const, text: `Entry ${index}` }],
    }));
    const { container } = render(
      <div className="h-[720px]">
        <SessionInspector session={{ id: "long-session", messages }} />
      </div>,
    );

    expect(container.querySelectorAll("[data-event-kind]")).toHaveLength(10);
    expect(screen.getByText("Entry 24")).toBeInTheDocument();
    expect(screen.queryByText("Entry 14")).not.toBeInTheDocument();
  });

  it("renders the initial prompt as readable markdown inside the user bubble", async () => {
    const { container } = render(
      <div className="h-[720px]">
        <SessionInspector
          session={{
            id: "prompt-session",
            title: "Parser session",
            initialPrompt:
              "# Review parser\n\n- inspect the source\n- run focused tests",
            messages: [
              {
                id: "first",
                role: "user",
                parts: [
                  {
                    type: "text",
                    text: "# Review parser\n\n- inspect the source\n- run focused tests",
                  },
                ],
              },
              {
                id: "reply",
                role: "assistant",
                parts: [{ type: "text", text: "On it." }],
              },
              {
                id: "followup",
                role: "user",
                parts: [{ type: "text", text: "Thanks" }],
              },
            ],
          }}
        />
      </div>,
    );
    const userRows = container.querySelectorAll('[data-event-kind="user"]');
    const initialPrompt = userRows[0] as HTMLElement;

    expect(
      within(initialPrompt).getByText("Initial prompt"),
    ).toBeInTheDocument();
    fireEvent.click(
      within(initialPrompt).getByRole("button", {
        name: "Initial prompt · Review parser",
      }),
    );
    expect(
      await within(initialPrompt).findByRole("heading", {
        name: "Review parser",
      }),
    ).toBeInTheDocument();
    expect(within(initialPrompt).getByRole("list")).toHaveTextContent(
      "inspect the source",
    );
    expect(userRows[1]).toHaveTextContent("You");
  });

  it("keeps the composer mounted across detail tabs", () => {
    render(
      <div className="h-[720px]">
        <SessionInspector
          session={INSPECTOR_SESSION}
          composer={<div>Continue session</div>}
        />
      </div>,
    );

    expect(screen.getByText("Continue session")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Plan" }));
    expect(screen.getByText("Continue session")).toBeInTheDocument();
  });

  it("renders the provider-aware header without a details sidebar", () => {
    render(
      <div className="h-[720px]">
        <SessionInspector session={INSPECTOR_SESSION} />
      </div>,
    );

    expect(
      screen.getByRole("heading", { name: "claude-opus-4-8" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/(?:Running|Completed) with/),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("banner")).getByText("High"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(screen.queryByText("Queued")).not.toBeInTheDocument();
    // The context meter now leads the header (moved from the right), with the
    // provider brand glyph — carrying its brand color — nested inside its ring.
    const contextMeter = within(screen.getByRole("banner")).getByLabelText(
      "Context 1% used",
    );
    expect(contextMeter.querySelector("svg")).not.toBeNull();
    const bannerSvgs = [...screen.getByRole("banner").querySelectorAll("svg")];
    expect(
      bannerSvgs.some((svg) => svg.classList.contains("text-[#C15F3C]")),
    ).toBe(true);
    expect(screen.getAllByLabelText("Context 1% used")).toHaveLength(1);
  });

  it("uses the session title and renders xhigh as a first-class effort", async () => {
    render(
      <div className="h-[720px]">
        <SessionInspector
          session={{
            ...INSPECTOR_SESSION,
            title: "You are organizing a set of changes",
            reasoningEffort: "xhigh",
          }}
        />
      </div>,
    );

    expect(
      screen.getByRole("heading", {
        name: "You are organizing a set of changes",
      }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("banner")).getByText("XHigh"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/(?:Running|Completed) with/),
    ).not.toBeInTheDocument();

    fireEvent.mouseEnter(screen.getByLabelText("Context 1% used"));
    expect(await screen.findByText("XHigh effort")).toBeInTheDocument();
  });

  it("falls back to the initial prompt when the session has no title", () => {
    render(
      <div className="h-[720px]">
        <SessionInspector
          session={{
            ...INSPECTOR_SESSION,
            initialPrompt: "Investigate the effort discrepancy",
          }}
        />
      </div>,
    );

    expect(
      screen.getByRole("heading", {
        name: "Investigate the effort discrepancy",
      }),
    ).toBeInTheDocument();
  });

  it("shows the full initial prompt as expandable markdown below a concise heading", async () => {
    render(
      <div className="h-[720px]">
        <SessionInspector
          session={{
            id: "header-prompt",
            initialPrompt:
              "# Review parser\n\n- inspect the source\n- run focused tests",
            messages: [],
          }}
        />
      </div>,
    );

    const banner = within(screen.getByRole("banner"));
    expect(
      banner.getByRole("heading", { name: "Review parser" }),
    ).toBeInTheDocument();
    fireEvent.click(banner.getByText("Initial prompt"));
    expect(await banner.findByRole("list")).toHaveTextContent(
      "run focused tests",
    );
  });

  it("renders unknown effort values as neutral metadata", () => {
    render(
      <div className="h-[720px]">
        <SessionInspector
          session={{
            ...INSPECTOR_SESSION,
            title: "Future effort",
            reasoningEffort: "ultra-plus",
          }}
        />
      </div>,
    );

    const effort = within(screen.getByRole("banner")).getByText("Ultra-plus");
    expect(effort.parentElement?.querySelector("svg")).toBeNull();
  });

  it("renders full unified session detail tabs", async () => {
    render(
      <div className="h-[720px]">
        <SessionInspector session={INSPECTOR_SESSION} />
      </div>,
    );

    expect(screen.getByText("done")).toBeInTheDocument();
    // Only the message carries its turn badge; the header has no turn legend.
    expect(screen.getAllByTitle("Turn turn-1")).toHaveLength(1);

    expect(
      screen.queryByRole("tab", { name: /Turns/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("tab", { name: /Agents/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Select session content: 1 of 1 session",
      }),
    );
    const hierarchy = screen.getByRole("tree", { name: "Session content" });
    expect(within(hierarchy).getByText("Review parity")).toBeInTheDocument();
    expect(within(hierarchy).getByText("Turn 1")).toBeInTheDocument();
    expect(within(hierarchy).getByText("Turn 3")).toBeInTheDocument();
    fireEvent.click(within(hierarchy).getByText("Review parity"));
    expect(within(hierarchy).getByText("Turn 2")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: "Select session content: 1 of 1 session",
      }),
    );

    fireEvent.click(screen.getByRole("tab", { name: "Files 2" }));
    expect(
      screen.getByRole("tree", { name: "Session files" }),
    ).toBeInTheDocument();
    // The file tree lists written files only until the Read toggle is pressed.
    expect(
      screen.queryByRole("treeitem", { name: "pkg/session/session.go" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Read/ }));
    expect(
      screen.getByRole("treeitem", { name: "pkg/session/session.go" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("treeitem", {
        name: "pkg/cli/webapp/src/SessionBrowser.tsx",
      }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Plan" }));
    expect(
      await screen.findByRole("heading", { name: "Implement parity panels" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Approvals 3" }));
    expect(screen.getByText("Needs manual review")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Costs $0.03" }));
    expect(screen.getAllByText("$0.03").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("tab", { name: "Metadata" }));
    expect(screen.getByText("/repo/.claude/session.jsonl")).toBeInTheDocument();
    expect(screen.getAllByText("anthropic").length).toBeGreaterThan(0);
    const eventsSection = screen
      .getByRole("heading", { name: "Events" })
      .closest("section");
    expect(eventsSection).not.toBeNull();
    fireEvent.click(
      within(eventsSection!)
        .getAllByRole("button", { name: "Expand value" })
        .at(-1)!,
    );
    expect(document.body.textContent).toContain("memory_citation");

    fireEvent.click(screen.getByRole("tab", { name: "Raw" }));
    expect(screen.getByText('"session-parity"')).toBeInTheDocument();
  });

  it("shows captain-hook's live state file on the Metadata tab", () => {
    const stateFile = "/cache/captain/session/1949a75e.json";
    render(
      <div className="h-[720px]">
        <SessionInspector
          session={{
            id: "hooked-session",
            messages: [],
            hook: {
              stateFile,
              alive: true,
              pid: 4242,
              socket: true,
              waiterArmed: true,
              waiter: {
                pid: 4300,
                armedAt: "2026-11-29T09:00:00Z",
                expiresAt: "2026-11-30T09:00:00Z",
              },
              surface: { surfaceId: "206ECDA4", workspaceId: "ws-1" },
              turns: { count: 3, lastEvent: "Stop" },
              lineage: { parentSessionId: "parent-1" },
              metadata: { gavel: { thread: "e7d54364" } },
              inbox: { queued: 1, read: 2 },
              updatedAt: "2026-11-29T09:05:00Z",
            },
          }}
        />
      </div>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Metadata" }));

    const hookSection = screen
      .getByRole("heading", { name: "Captain hook" })
      .closest("section");
    expect(hookSection).not.toBeNull();
    const hook = within(hookSection!);
    expect(hook.getByText(stateFile)).toBeInTheDocument();
    expect(hook.getByText("alive - pid 4242")).toBeInTheDocument();
    expect(hook.getByText("known")).toBeInTheDocument();
    expect(hook.getByText(/^armed until /)).toBeInTheDocument();
    expect(hook.getByText("206ECDA4 (ws-1)")).toBeInTheDocument();
    expect(hook.getByText("3 - last Stop")).toBeInTheDocument();
    expect(hook.getByText("1 queued, 2 read")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Owner metadata" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Lineage" })).toBeInTheDocument();
  });

  it("renders schema-constrained results in a dedicated Output tab", () => {
    render(
      <div className="h-[720px]">
        <SessionInspector
          session={{
            ...INSPECTOR_SESSION,
            structuredOutput: {
              scorecards: [{ dimension: "answer-relevancy", score: 5 }],
            },
          }}
        />
      </div>,
    );

    fireEvent.click(screen.getByRole("tab", { name: "Output" }));

    expect(document.body.textContent).toContain("scorecards");
    expect(document.body.textContent).toContain("answer-relevancy");
  });

  it("falls back to Transcript when Output is requested for a legacy session", () => {
    render(
      <div className="h-[720px]">
        <SessionInspector session={[]} defaultTab="output" />
      </div>,
    );

    expect(
      screen.queryByRole("tab", { name: "Output" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Transcript" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  it("keeps the hierarchy picker left aligned across detail tabs", () => {
    render(
      <div className="h-[720px]">
        <SessionInspector session={INSPECTOR_SESSION} />
      </div>,
    );

    const hierarchyToolbar = screen.getByRole("toolbar", {
      name: "Session content controls",
    });
    const hierarchyPicker = within(hierarchyToolbar).getByRole("button", {
      name: "Select session content: 1 of 1 session",
    });
    expect(hierarchyToolbar).toHaveClass("justify-start");
    const viewerActions = screen.getByRole("group", {
      name: "Session viewer actions",
    });
    expect(
      within(viewerActions).queryByRole("button", {
        name: "Select session content: 1 of 1 session",
      }),
    ).not.toBeInTheDocument();
    expect(
      within(viewerActions).getByRole("button", { name: "Session options" }),
    ).toBeInTheDocument();
    expect(
      within(viewerActions).queryByLabelText("Turn colors"),
    ).not.toBeInTheDocument();
    const messageBadges = screen.getAllByTestId("message-turn-badge");
    expect(messageBadges).toHaveLength(3);
    expect(messageBadges[0]).toHaveClass("px-1", "py-px", "text-[9px]");
    expect(messageBadges[0]?.getAttribute("data-turn-color")).not.toBe(
      messageBadges[1]?.getAttribute("data-turn-color"),
    );
    expect(messageBadges[2]).toHaveTextContent("turn-3");
    expect(
      messageBadges[2]?.closest('[data-event-kind="assistant"]'),
    ).toHaveTextContent("third turn");

    fireEvent.click(hierarchyPicker);
    const tree = screen.getByRole("tree", { name: "Session content" });
    fireEvent.click(within(tree).getByText("Review parity"));
    fireEvent.click(
      within(tree).getByRole("checkbox", { name: "Include Turn 2" }),
    );
    expect(screen.queryByText("second turn")).not.toBeInTheDocument();
    expect(screen.getByText("done")).toBeInTheDocument();
    expect(screen.getAllByTestId("message-turn-badge")).toHaveLength(2);

    fireEvent.click(hierarchyPicker);
    fireEvent.click(screen.getByRole("tab", { name: /^Costs/ }));
    expect(
      within(
        screen.getByRole("toolbar", { name: "Session content controls" }),
      ).getByRole("button", {
        name: "Select session content: 1 of 1 session",
      }),
    ).toBeVisible();
  });

  it("renders plan markdown inline and enables editing explicitly", async () => {
    const onPlanChange = vi.fn();
    render(
      <div className="h-[720px]">
        <SessionInspector
          session={INSPECTOR_SESSION}
          defaultTab="plan"
          onPlanChange={onPlanChange}
        />
      </div>,
    );

    expect(
      await screen.findByRole("heading", { name: "Implement parity panels" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit plan" }));
    const editor = screen.getByRole("textbox", { name: "Plan markdown" });
    fireEvent.change(editor, { target: { value: "# Revised plan" } });
    expect(onPlanChange).toHaveBeenCalledWith("# Revised plan");
    fireEvent.click(screen.getByRole("button", { name: "Done editing plan" }));
    expect(await screen.findByText("Revised plan")).toBeInTheDocument();
  });
});
