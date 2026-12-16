import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ChatTransport, UIMessage, UIMessageChunk } from "ai";
import { Chat } from "./Chat";
import type { ChatModel } from "./types";

function completeTurn(): ReadableStream<UIMessageChunk> {
  return new ReadableStream<UIMessageChunk>({
    start(controller) {
      controller.enqueue({ type: "start" });
      controller.enqueue({ type: "start-step" });
      controller.enqueue({ type: "finish-step" });
      controller.enqueue({ type: "finish" });
      controller.close();
    },
  });
}

function recordingTransport(sendMessages = vi.fn()): ChatTransport<UIMessage> {
  return {
    sendMessages(options) {
      sendMessages(options);
      return Promise.resolve(completeTurn());
    },
    reconnectToStream() {
      return Promise.resolve(null);
    },
  };
}

const RESOLVED_MODEL: ChatModel = {
  id: "anthropic/claude-sonnet-4-5",
  provider: "anthropic",
  label: "Claude Sonnet 4.5",
  reasoning: true,
  contextWindow: 200_000,
};

const RUNTIME_MODEL: ChatModel = {
  ...RESOLVED_MODEL,
  capabilitiesKnown: true,
  supportedEfforts: ["low", "medium", "high"],
  defaultEffort: "medium",
  runtime: {
    model: "claude-sonnet-4-5",
    id: RESOLVED_MODEL.id,
    mode: "api",
    effort: "medium",
  },
};

describe("Chat follow-ups", () => {
  it("restores the server queue on refresh and removes a selected message without steering", async () => {
    let queued = [
      { messageId: "m1", text: "Summarize" },
      { messageId: "m2", text: "List risks" },
    ];
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        if (String(input).endsWith("/message")) {
          const body = JSON.parse(String(init?.body));
          expect(body).toMatchObject({ delivery: "cancel", messageId: "m2" });
          queued = queued.slice(0, 1);
          return Response.json({ status: "cancelled" });
        }
        if (String(input).endsWith("/chat"))
          return Response.json({
            capabilities: { steer: false },
            state: { status: "running", turnId: "t1", queued },
          });
        return Response.json(
          { id: "thread", messages: [] },
          { headers: { "X-Captain-Chat-Delivery": "queue" } },
        );
      });
    try {
      render(
        <Chat
          threadId="thread"
          sessionsApi="/sessions"
          models={[]}
          modelsApi={null}
          transport={recordingTransport()}
        />,
      );
      await screen.findByText("Queued: Summarize");
      expect(screen.queryByRole("button", { name: "Send now" })).toBeNull();
      expect(screen.getByRole("button", { name: "Send" })).toHaveAttribute("data-delivery", "queue");
      fireEvent.click(
        screen.getByRole("button", { name: "Remove queued message 2" }),
      );
      await waitFor(() =>
        expect(screen.queryByText("Queued: List risks")).toBeNull(),
      );
      expect(screen.getByText("Queued: Summarize")).toBeInTheDocument();
    } finally {
      fetcher.mockRestore();
    }
  });

  it("offers Send now for unfinished history and retries the same user message once", async () => {
    const sendMessages = vi
      .fn()
      .mockRejectedValueOnce(
        new Error(
          'message 9 part 1: tool call "call_old" is not terminal (state "input-available")',
        ),
      )
      .mockResolvedValueOnce(completeTurn())
      .mockRejectedValueOnce(
        new Error(
          'message 9 part 1: tool call "call_old" is not terminal (state "approval-requested")',
        ),
      );
    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={{ ...recordingTransport(), sendMessages }}
      />,
    );
    sendFromComposer("Continue");
    fireEvent.click(await screen.findByRole("button", { name: "Send now" }));
    await waitFor(() => expect(sendMessages).toHaveBeenCalledTimes(2));
    expect(sendMessages.mock.calls[1]?.[0]).toMatchObject({
      trigger: "submit-message",
      messageId: undefined,
      messages: sendMessages.mock.calls[0]?.[0].messages,
      body: { sendNow: true },
    });
    sendFromComposer("Next");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "approval-requested",
    );
    expect(screen.queryByRole("button", { name: "Send now" })).toBeNull();
    expect(sendMessages.mock.calls[2]?.[0].body?.sendNow).toBeUndefined();
  });

  it("requests automatic steering and can promote a fallback queue entry", async () => {
    let queued: { messageId: string; text: string }[] = [];
    const posted: Record<string, unknown>[] = [];
    const fetcher = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        if (String(input).endsWith("/message")) {
          const body = JSON.parse(String(init?.body));
          posted.push(body);
          queued = body.delivery === "steer" ? [] : [body];
          return Response.json({
            status: queued.length ? "queued" : "steered",
          });
        }
        if (String(input).endsWith("/chat"))
          return Response.json({
            capabilities: { steer: true },
            state: { status: "running", turnId: "turn", queued },
          });
        return Response.json(
          { id: "thread", messages: [] },
          { headers: { "X-Captain-Chat-Delivery": "queue" } },
        );
      });
    const sendMessages = vi.fn();
    try {
      render(
        <Chat
          threadId="thread"
          sessionsApi="/sessions"
          models={[]}
          modelsApi={null}
          transport={recordingTransport(sendMessages)}
        />,
      );
      await screen.findByRole("button", { name: "Stop" });
      expect(screen.getByRole("button", { name: "Send" })).toHaveAttribute("data-delivery", "steer");
      sendFromComposer("Change direction");
      fireEvent.click(await screen.findByRole("button", { name: "Send now" }));
      await waitFor(() => expect(posted).toHaveLength(2));
      expect(posted[0]?.delivery).toBeUndefined();
      expect(posted[0]).toMatchObject({
        expectedTurnId: "turn",
        text: "Change direction",
        messageId: expect.any(String),
      });
      expect(posted[1]).toMatchObject({
        delivery: "steer",
        messageId: posted[0]?.messageId,
        expectedTurnId: "turn",
      });
      expect(
        fetcher.mock.calls.some(([url]) => String(url).endsWith("/interrupt")),
      ).toBe(false);
      expect(sendMessages).not.toHaveBeenCalled();
    } finally {
      fetcher.mockRestore();
    }
  });
});

describe("Chat runtime controls", () => {
  it("does not report a model change when a shared row keeps its identity", () => {
    const apiModel: ChatModel = {
      id: "openai/gpt-5.6-luna",
      provider: "openai",
      label: "GPT-5.6 Luna",
      reasoning: false,
      configured: true,
      capabilitiesKnown: true,
      runtime: {
        id: "openai/gpt-5.6-luna",
        model: "gpt-5.6-luna",
        mode: "api",
      },
    };
    const agentModel: ChatModel = {
      id: "gpt-5.6-luna",
      provider: "codex-agent",
      label: "GPT-5.6 Luna",
      reasoning: false,
      configured: true,
      capabilitiesKnown: true,
      runtime: {
        model: "gpt-5.6-luna",
      },
    };
    const onRuntimeChange = vi.fn();
    const onModelChange = vi.fn();

    render(
      <Chat
        models={[apiModel, agentModel]}
        modelsApi={null}
        defaultModel={agentModel.id}
        defaultRuntime={{ model: "gpt-5.6-luna", mode: "agent" }}
        runtimeFamilies={[
          {
            id: "codex",
            label: "Codex",
            provider: "codex-agent",
            modes: [
              {
                id: "agent",
                label: "Agent",
                provider: "codex-agent",
              },
              {
                id: "cli",
                label: "CLI",
                provider: "codex-agent",
              },
            ],
          },
        ]}
        transport={recordingTransport()}
        onRuntimeChange={onRuntimeChange}
        onModelChange={onModelChange}
      />,
    );

    fireEvent.click(screen.getByTitle("Runtime mode — Agent"));
    fireEvent.click(screen.getByRole("menuitem", { name: "CLI" }));

    expect(onRuntimeChange).toHaveBeenCalledWith({
      model: "gpt-5.6-luna",
      mode: "cli",
    });
    expect(onModelChange).not.toHaveBeenCalled();
  });

  it("renders the shared RuntimeBar mode, model and effort controls", () => {
    render(
      <Chat
        models={[RUNTIME_MODEL]}
        modelsApi={null}
        defaultModel={RUNTIME_MODEL.id}
        transport={recordingTransport()}
      />,
    );

    expect(screen.getByTitle("Runtime mode — API")).toBeInTheDocument();
    expect(screen.getByTitle("Model — claude-sonnet-4-5")).toHaveTextContent("Claude Sonnet 4.5");
    expect(screen.getByTitle("Reasoning effort")).toHaveTextContent("Medium");
    expect(screen.getByRole("combobox", { name: "Model" })).toBe(
      screen.getByTitle("Model — claude-sonnet-4-5"),
    );
    expect(
      screen.queryByRole("combobox", { name: "Reasoning effort" }),
    ).not.toBeInTheDocument();
  });

  it("updates the complete runtime when the combo changes family", () => {
    const onRuntimeChange = vi.fn();
    render(
      <Chat
        models={[RUNTIME_MODEL]}
        modelsApi={null}
        defaultModel={RUNTIME_MODEL.id}
        transport={recordingTransport()}
        onRuntimeChange={onRuntimeChange}
        runtimeFamilies={[
          { id: "claude", label: "Claude", provider: "anthropic", modes: [{ id: "api", label: "API" }] },
          { id: "codex", label: "Codex", provider: "openai", modes: [{ id: "api", label: "API" }] },
        ]}
      />,
    );

    fireEvent.click(screen.getByTitle("Model — claude-sonnet-4-5"));
    fireEvent.mouseDown(screen.getByRole("option", { name: "Custom model…" }));

    expect(onRuntimeChange).toHaveBeenCalledWith({
      mode: "api",
      effort: "medium",
    });
    expect(screen.getByTitle("Model — unspecified")).toHaveTextContent("Codex");
    expect(screen.getByTitle("Runtime mode — API")).toBeInTheDocument();
  });
});

/** Types `text` into the composer and presses Send — the only way a turn now
 *  starts, since nothing submits on the user's behalf. */
function sendFromComposer(text: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
}

describe("Chat initialPrompt", () => {
  it("prefills the composer and sends nothing", async () => {
    const sendMessages = vi.fn();

    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport(sendMessages)}
        initialPrompt={{ id: 1, text: "Inspect the ledger" }}
      />,
    );

    await waitFor(() =>
      expect(screen.getByRole("textbox")).toHaveValue("Inspect the ledger"),
    );
    expect(sendMessages).not.toHaveBeenCalled();
  });

  it("prefills without waiting for canonical session hydration", async () => {
    const sendMessages = vi.fn();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockReturnValue(new Promise<Response>(() => {}));

    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport(sendMessages)}
        threadId="session-1"
        sessionsApi="/api/chat/sessions"
        initialPrompt={{ id: 1, text: "Inspect the ledger" }}
      />,
    );

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    expect(screen.getByRole("textbox")).toHaveValue("Inspect the ledger");
    expect(sendMessages).not.toHaveBeenCalled();
    fetchMock.mockRestore();
  });

  it("consumes each initial prompt id once", async () => {
    const onInitialPromptConsumed = vi.fn();
    const transport = recordingTransport();
    const prompt = { id: 1, text: "Fix this formula" };

    const { rerender } = render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={transport}
        initialPrompt={prompt}
        onInitialPromptConsumed={onInitialPromptConsumed}
      />,
    );

    const textbox = screen.getByRole("textbox");
    await waitFor(() => expect(textbox).toHaveValue("Fix this formula"));
    expect(onInitialPromptConsumed).toHaveBeenCalledTimes(1);

    // The same id must not clobber what the user has since typed.
    fireEvent.change(textbox, { target: { value: "my own words" } });
    rerender(
      <Chat
        models={[]}
        modelsApi={null}
        transport={transport}
        initialPrompt={prompt}
        onInitialPromptConsumed={onInitialPromptConsumed}
      />,
    );
    expect(textbox).toHaveValue("my own words");
    expect(onInitialPromptConsumed).toHaveBeenCalledTimes(1);

    rerender(
      <Chat
        models={[]}
        modelsApi={null}
        transport={transport}
        initialPrompt={{ id: 2, text: prompt.text }}
        onInitialPromptConsumed={onInitialPromptConsumed}
      />,
    );
    await waitFor(() => expect(textbox).toHaveValue("Fix this formula"));
    expect(onInitialPromptConsumed).toHaveBeenCalledTimes(2);
  });

  it("uses the Captain thread id as the stable AI SDK chat id", async () => {
    const sendMessages = vi.fn();
    const transport = recordingTransport(sendMessages);

    const { rerender } = render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={transport}
        threadId="thread-1"
      />,
    );

    sendFromComposer("Inspect account one");
    await waitFor(() => expect(sendMessages).toHaveBeenCalledTimes(1));
    expect(sendMessages.mock.calls[0]?.[0]).toMatchObject({
      chatId: "thread-1",
      messages: [expect.objectContaining({ role: "user" })],
    });

    rerender(
      <Chat
        models={[]}
        modelsApi={null}
        transport={transport}
        threadId="thread-2"
      />,
    );

    sendFromComposer("Inspect account two");
    await waitFor(() => expect(sendMessages).toHaveBeenCalledTimes(2));
    expect(sendMessages.mock.calls[1]?.[0]).toMatchObject({
      chatId: "thread-2",
      messages: [expect.objectContaining({ role: "user" })],
    });
    expect(sendMessages.mock.calls[1]?.[0].messages).toHaveLength(1);
  });

  it("submits the selected model's exact runtime without conflicting scalar fields", async () => {
    const runtimeModel: ChatModel = {
      ...RESOLVED_MODEL,
      id: "claude-sonnet-5",
      runtime: {
        model: "claude-sonnet-5",
        mode: "agent",
      },
    };
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("", {
        status: 200,
        headers: {
          "content-type": "text/event-stream",
          "x-vercel-ai-ui-message-stream": "v1",
        },
      }),
    );

    render(
      <Chat
        api="/api/chat"
        models={[runtimeModel]}
        modelsApi={null}
        defaultModel={runtimeModel.id}
      />,
    );

    sendFromComposer("Inspect the ledger");
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const request = fetchMock.mock.calls[0]?.[1];
    expect(JSON.parse(String(request?.body))).toMatchObject({
      runtime: runtimeModel.runtime,
    });
    expect(JSON.parse(String(request?.body))).not.toHaveProperty("model");
    fetchMock.mockRestore();
  });
});

describe("Chat proposed prompts", () => {
  it("fills the composer from a chip instead of sending it", async () => {
    const sendMessages = vi.fn();
    const onProposedPromptsConsumed = vi.fn();

    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport(sendMessages)}
        proposedPrompts={[
          { label: "Review this cell", prompt: "Help me review this cell." },
          "Explain this figure",
        ]}
        onProposedPromptsConsumed={onProposedPromptsConsumed}
      />,
    );

    expect(screen.getByRole("textbox")).toHaveValue("");
    fireEvent.click(screen.getByRole("button", { name: "Review this cell" }));

    await waitFor(() =>
      expect(screen.getByRole("textbox")).toHaveValue(
        "Help me review this cell.",
      ),
    );
    expect(sendMessages).not.toHaveBeenCalled();
    expect(onProposedPromptsConsumed).toHaveBeenCalledTimes(1);
  });

  it("keeps proposed prompts offered once the conversation has started", () => {
    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport()}
        suggestions={["Show recent transactions"]}
        proposedPrompts={["Explain this figure"]}
        initialMessages={[
          {
            id: "m1",
            role: "user",
            parts: [{ type: "text", text: "earlier question" }],
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Explain this figure" }),
    ).toBeInTheDocument();
    // The static empty-state list retires once a turn exists; the proposals do not.
    expect(
      screen.queryByRole("button", { name: "Show recent transactions" }),
    ).not.toBeInTheDocument();
  });

  it("does not fall back to the static suggestions after a proposal is picked", async () => {
    // Mirrors ChatWindow, which clears the panel's proposals once consumed.
    function ClearingHost() {
      const [proposed, setProposed] = useState<string[] | null>([
        "Explain this figure",
      ]);
      return (
        <Chat
          models={[]}
          modelsApi={null}
          transport={recordingTransport()}
          suggestions={["Show recent transactions"]}
          proposedPrompts={proposed}
          onProposedPromptsConsumed={() => setProposed(null)}
        />
      );
    }
    render(<ClearingHost />);

    fireEvent.click(screen.getByRole("button", { name: "Explain this figure" }));

    await waitFor(() =>
      expect(screen.getByRole("textbox")).toHaveValue("Explain this figure"),
    );
    // The panel was opened about one specific thing; the application's generic
    // prompts are a non-sequitur underneath it.
    expect(
      screen.queryByRole("button", { name: "Show recent transactions" }),
    ).not.toBeInTheDocument();
  });

  it("retires the static suggestions once a message exists", () => {
    // `initialMessages` seeds the conversation at mount, so the empty and
    // started cases are separate mounts rather than a rerender.
    const { unmount } = render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport()}
        suggestions={["Show recent transactions"]}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Show recent transactions" }),
    ).toBeInTheDocument();
    unmount();

    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport()}
        suggestions={["Show recent transactions"]}
        initialMessages={[
          {
            id: "m1",
            role: "user",
            parts: [{ type: "text", text: "earlier question" }],
          },
        ]}
      />,
    );

    expect(
      screen.queryByRole("button", { name: "Show recent transactions" }),
    ).not.toBeInTheDocument();
  });
});

describe("Chat context meter", () => {
  it("renders before usage when the thread id is resolved", () => {
    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport()}
        threadId="session-01JZQX7TXAXQM0RHD7XCGBF8F0"
      />,
    );

    expect(screen.getByLabelText("Context unavailable")).toBeInTheDocument();
  });

  it("renders before usage when the selected model is resolved", () => {
    render(
      <Chat
        models={[RESOLVED_MODEL]}
        modelsApi={null}
        defaultModel={RESOLVED_MODEL.id}
        transport={recordingTransport()}
      />,
    );

    expect(screen.getByLabelText("Context unavailable")).toBeInTheDocument();
  });

  it("shows terminal metadata instead of selected runtime identity", async () => {
    const runtimeModel: ChatModel = {
      ...RESOLVED_MODEL,
      runtime: {
        mode: "agent",
      },
    };
    render(
      <Chat
        models={[runtimeModel]}
        modelsApi={null}
        defaultModel={runtimeModel.id}
        transport={recordingTransport()}
        threadId="request-thread"
        initialMessages={[
          {
            id: "assistant-terminal",
            role: "assistant",
            parts: [],
            metadata: {
              provider: "anthropic",
              mode: "cmux",
              executionMode: "cmux",
              model: "claude-opus-terminal",
              captainSessionId: "captain-session",
              providerSessionId: "provider-session",
              threadId: "terminal-thread",
              turnId: "terminal-turn",
            },
          },
        ]}
      />,
    );

    fireEvent.mouseEnter(screen.getByLabelText("Context unavailable"));

    expect(await screen.findByRole("tooltip")).toBeInTheDocument();
    expect(screen.getByText("claude-opus-terminal")).toBeInTheDocument();
    expect(screen.getByText("anthropic")).toBeInTheDocument();
    expect(screen.getByText("cmux")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Copy captain session ID" }),
    ).toHaveAttribute("title", "captain-session");
    expect(
      screen.getByRole("button", { name: "Copy provider session ID" }),
    ).toHaveAttribute("title", "provider-session");
    expect(
      screen.getByRole("button", { name: "Copy thread ID" }),
    ).toHaveAttribute("title", "terminal-thread");
    expect(
      screen.getByRole("button", { name: "Copy turn ID" }),
    ).toHaveAttribute("title", "terminal-turn");
    expect(screen.queryByText("agent")).not.toBeInTheDocument();
    expect(screen.queryByText("request-thread")).not.toBeInTheDocument();
  });
});

describe("Chat Captain session projection", () => {
  const pendingMessage = (): UIMessage => ({
    id: "assistant-pending",
    role: "assistant",
    parts: [
      {
        type: "dynamic-tool",
        toolCallId: "call-account-1",
        toolName: "account_edit",
        state: "approval-requested",
        input: { id: "account-1" },
        approval: { id: "approval-1" },
      },
    ],
  });

  it("hydrates messages from the Captain session GET", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "session-1",
          revision: 2,
          context: {
            usedTokens: 128_138,
            windowTokens: 1_000_000,
            freePercent: 87,
          },
          usage: { inputTokens: 120_000, outputTokens: 8_138 },
          cost: { providerCostUSD: 7.35 },
          modelMode: "agent",
          executionMode: "agent",
          model: "claude-opus-5",
          providerSessionId: "provider-session-1",
          messages: [
            {
              id: "user-1",
              role: "user",
              parts: [{ type: "text", text: "Edit the account" }],
            },
            {
              ...pendingMessage(),
              metadata: {
                context: { usedTokens: 660_747, windowTokens: 1_050_000, freePercent: 37 },
                usage: { totalTokens: 663_270 },
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport()}
        threadId="session-1"
        sessionsApi="/api/chat/sessions"
      />,
    );

    expect(await screen.findByText("Edit the account")).toBeInTheDocument();
    expect(screen.getByLabelText("Context 13% used")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/chat/sessions/session-1", {
      headers: { Accept: "application/json" },
    });
    fetchMock.mockRestore();
  });

  it("reports authoritative runtime hydration and excludes fork seeds from the message count", async () => {
    const onSessionHydrated = vi.fn();
    const onMessageCountChange = vi.fn();
    const session = {
      id: "session-1",
      revision: 2,
      runtime: { model: "gpt-5", mode: "api" },
      messages: [
        {
          id: "fork-seed",
          role: "user",
          parts: [
            {
              type: "data-fork-seed",
              data: { forkedFrom: "source-1", title: "Source" },
            },
            { type: "text", text: "Prior transcript" },
          ],
        },
        {
          id: "user-1",
          role: "user",
          parts: [{ type: "text", text: "Continue here" }],
        },
      ],
    };
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json(session));

    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport()}
        threadId="session-1"
        sessionsApi="/api/chat/sessions"
        onSessionHydrated={onSessionHydrated}
        onMessageCountChange={onMessageCountChange}
      />,
    );

    expect(await screen.findByText("Continue here")).toBeInTheDocument();
    expect(screen.getByText("Forked from Source")).toBeInTheDocument();
    expect(onSessionHydrated).toHaveBeenCalledWith(session);
    expect(onMessageCountChange).toHaveBeenLastCalledWith(1);
    fetchMock.mockRestore();
  });

  it("replaces local messages with the session returned by approval", async () => {
    const sendMessages = vi.fn();
    let respondToApproval!: (response: Response) => void;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "session-1",
            revision: 2,
            context: { usedTokens: 128_138, windowTokens: 1_000_000, freePercent: 87 },
            messages: [pendingMessage()],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          respondToApproval = resolve;
        }),
      );
    const approvalResponse = () =>
        new Response(
          JSON.stringify({
            id: "session-1",
            revision: 3,
            context: { usedTokens: 89_595, windowTokens: 258_400, freePercent: 69 },
            messages: [
              {
                id: "assistant-pending",
                role: "assistant",
                parts: [
                  {
                    type: "dynamic-tool",
                    toolCallId: "call-account-1",
                    toolName: "account_edit",
                    state: "output-available",
                    input: { id: "account-1" },
                    output: { updated: true },
                    approval: { id: "approval-1", approved: true },
                  },
                  { type: "text", text: "Updated from Captain." },
                ],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );

    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport(sendMessages)}
        threadId="session-1"
        sessionsApi="/api/chat/sessions"
        initialMessages={[pendingMessage()]}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Approve" })).toHaveAttribute(
        "aria-busy",
        "true",
      ),
    );
    expect(screen.getByRole("button", { name: "Deny" })).toBeDisabled();
    respondToApproval(approvalResponse());

    await waitFor(() =>
      expect(screen.getByText("Updated from Captain.")).toBeInTheDocument(),
    );
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/chat/sessions/session-1/approvals/approval-1",
      expect.objectContaining({ method: "POST" }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sendMessages).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Context 31% used")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Approve" }),
    ).not.toBeInTheDocument();
    fetchMock.mockRestore();
  });

  it("keeps a rejected decision pending and shows the server reason", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: "session-1",
            revision: 2,
            messages: [pendingMessage()],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response("approval already resolved", { status: 409 }),
      );

    render(
      <Chat
        models={[]}
        modelsApi={null}
        transport={recordingTransport()}
        threadId="session-1"
        sessionsApi="/api/chat/sessions"
        initialMessages={[pendingMessage()]}
      />,
    );

    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));

    expect(
      await screen.findByText(
        "Tool approval failed with status 409: approval already resolved",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument();
    fetchMock.mockRestore();
  });

  it("does not let an approval response overwrite a newly selected thread", async () => {
    let resolveApproval: ((response: Response) => void) | undefined;
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith("/session-1")) {
          return Promise.resolve(
            Response.json({
              id: "session-1",
              messages: [pendingMessage()],
            }),
          );
        }
        if (url.includes("/session-1/approvals/")) {
          return new Promise<Response>((resolve) => {
            resolveApproval = resolve;
          });
        }
        if (url.endsWith("/session-2")) {
          return Promise.resolve(
            Response.json({
              id: "session-2",
              messages: [
                {
                  id: "thread-2-user",
                  role: "user",
                  parts: [{ type: "text", text: "Thread two history" }],
                },
              ],
            }),
          );
        }
        throw new Error(`unexpected request ${url}`);
      });
    const props = {
      models: [],
      modelsApi: null,
      transport: recordingTransport(),
      sessionsApi: "/api/chat/sessions",
    } as const;
    const { rerender } = render(<Chat {...props} threadId="session-1" />);

    fireEvent.click(await screen.findByRole("button", { name: "Approve" }));
    await waitFor(() => expect(resolveApproval).toBeTypeOf("function"));
    rerender(<Chat {...props} threadId="session-2" />);
    expect(await screen.findByText("Thread two history")).toBeInTheDocument();

    await act(async () => {
      resolveApproval?.(
        Response.json({
          id: "session-1",
          messages: [
            {
              id: "old-thread-assistant",
              role: "assistant",
              parts: [{ type: "text", text: "Old approval response" }],
            },
          ],
        }),
      );
      await Promise.resolve();
    });
    expect(screen.getByText("Thread two history")).toBeInTheDocument();
    expect(screen.queryByText("Old approval response")).not.toBeInTheDocument();
    fetchMock.mockRestore();
  });
});
