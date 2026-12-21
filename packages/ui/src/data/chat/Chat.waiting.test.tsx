import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ChatTransport, UIMessage, UIMessageChunk } from "ai";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Chat } from "./Chat";

const history: UIMessage[] = [
  { id: "u1", role: "user", parts: [{ type: "text", text: "Check the open PRs" }] },
  {
    id: "a1",
    role: "assistant",
    parts: [
      { type: "text", text: "Listing the open PRs now." },
      {
        type: "dynamic-tool",
        toolCallId: "list",
        toolName: "listPullRequests",
        state: "output-available",
        input: { repo: "acme" },
        output: { count: 3 },
      },
    ],
  },
];

afterEach(() => vi.restoreAllMocks());

describe("Chat while waiting for a response", () => {
  it("keeps the transcript rows on screen until the new turn streams", async () => {
    let resolveTurn!: (stream: ReadableStream<UIMessageChunk>) => void;
    const transport: ChatTransport<UIMessage> = {
      sendMessages: () => new Promise((resolve) => { resolveTurn = resolve; }),
      reconnectToStream: async () => null,
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/chat"))
        return Response.json({ state: { status: "idle", turnId: "", queued: [] }, capabilities: { steer: false } });
      return Response.json({ id: "thread-a", messages: history });
    });

    render(<Chat models={[]} modelsApi={null} sessionsApi="/api/chat/sessions" threadId="thread-a" transport={transport} />);
    const toolRows = () => screen.queryAllByText(/listPullRequests/);
    await waitFor(() => {
      expect(screen.getByText("Listing the open PRs now.")).toBeInTheDocument();
      expect(toolRows().length).toBeGreaterThan(0);
    });
    const rowsBefore = toolRows().length;

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Which can be closed?" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Waiting for response...")).toBeInTheDocument();
    expect(screen.getByText("Check the open PRs")).toBeInTheDocument();
    expect(screen.getByText("Listing the open PRs now.")).toBeInTheDocument();
    expect(toolRows()).toHaveLength(rowsBefore);

    await act(async () => {
      resolveTurn(new ReadableStream({
        start(controller) {
          controller.enqueue({ type: "start" });
          controller.enqueue({ type: "finish" });
          controller.close();
        },
      }));
    });
  });

  it("keeps a still-streaming turn's rows on screen when a follow-up is queued", async () => {
    const turns: Array<ReadableStreamDefaultController<UIMessageChunk>> = [];
    const transport: ChatTransport<UIMessage> = {
      sendMessages: async () => new ReadableStream<UIMessageChunk>({ start(controller) { turns.push(controller); } }),
      reconnectToStream: async () => null,
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/chat"))
        return Response.json({ state: { status: "running", turnId: "turn-1", queued: [] }, capabilities: { steer: true } });
      if (url.endsWith("/message")) return Response.json({ status: "queued" });
      return Response.json({ id: "thread-a", messages: [] }, { headers: { "X-Captain-Chat-Delivery": "queue" } });
    });
    render(<Chat models={[]} modelsApi={null} sessionsApi="/api/chat/sessions" threadId="thread-a" transport={transport} />);
    const send = (text: string) => {
      fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    };
    send("Check the open PRs");
    await waitFor(() => expect(turns).toHaveLength(1));
    act(() => {
      for (const chunk of [
        { type: "start", messageId: "turn-1-assistant" },
        { type: "start-step" },
        { type: "text-start", id: "t1" },
        { type: "text-delta", id: "t1", delta: "Listing the open PRs now." },
        { type: "text-end", id: "t1" },
        { type: "tool-input-available", toolCallId: "list", toolName: "listPullRequests", input: { repo: "acme" }, dynamic: true },
      ] as UIMessageChunk[]) turns[0]!.enqueue(chunk);
    });
    // The SDK applies chunks asynchronously; let the stream drain before asserting.
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 100)); });
    expect(screen.getByText("Listing the open PRs now.")).toBeInTheDocument();
    const rowsBefore = screen.queryAllByText(/listPullRequests/).length;
    expect(rowsBefore).toBeGreaterThan(0);

    send("Which can be closed?");
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 50)); });
    expect(screen.getByText("Listing the open PRs now.")).toBeInTheDocument();
    expect(screen.queryAllByText(/listPullRequests/)).toHaveLength(rowsBefore);
  });

  it("keeps a streamed turn's rows on screen while the next send waits", async () => {
    const turns: Array<(stream: ReadableStream<UIMessageChunk>) => void> = [];
    const transport: ChatTransport<UIMessage> = {
      sendMessages: () => new Promise((resolve) => { turns.push(resolve); }),
      reconnectToStream: async () => null,
    };
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith("/chat"))
        return Response.json({ state: { status: "idle", turnId: "", queued: [] }, capabilities: { steer: false } });
      return Response.json({ id: "thread-a", messages: [] });
    });
    render(<Chat models={[]} modelsApi={null} sessionsApi="/api/chat/sessions" threadId="thread-a" transport={transport} />);

    const send = (text: string) => {
      fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
      fireEvent.click(screen.getByRole("button", { name: "Send" }));
    };
    send("Check the open PRs");
    await waitFor(() => expect(turns).toHaveLength(1));
    await act(async () => {
      turns[0]!(new ReadableStream({
        start(controller) {
          for (const chunk of [
            { type: "start", messageId: "turn-1-assistant" },
            { type: "start-step" },
            { type: "text-start", id: "t1" },
            { type: "text-delta", id: "t1", delta: "Listing the open PRs now." },
            { type: "text-end", id: "t1" },
            { type: "tool-input-available", toolCallId: "list", toolName: "listPullRequests", input: { repo: "acme" }, dynamic: true },
            { type: "tool-output-available", toolCallId: "list", output: { count: 3 }, dynamic: true },
            { type: "finish-step" },
            { type: "finish" },
          ] as UIMessageChunk[]) controller.enqueue(chunk);
          controller.close();
        },
      }));
    });
    expect(await screen.findByText("Listing the open PRs now.")).toBeInTheDocument();
    const rowsBefore = screen.queryAllByText(/listPullRequests/).length;
    expect(rowsBefore).toBeGreaterThan(0);

    send("Which can be closed?");
    expect(await screen.findByText("Waiting for response...")).toBeInTheDocument();
    expect(screen.getByText("Listing the open PRs now.")).toBeInTheDocument();
    expect(screen.queryAllByText(/listPullRequests/)).toHaveLength(rowsBefore);
  });
});
