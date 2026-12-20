import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Chat } from "./Chat";

afterEach(() => vi.restoreAllMocks());

function setupQueue(post: () => Promise<Response>) {
  const hydrated = vi.fn();
  const consumed = vi.fn();
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    if (String(url).endsWith("/chat"))
      return Response.json({
        state: { status: "running", queued: [], turnId: "turn" },
        capabilities: { steer: false },
      });
    if (String(url).endsWith("/message")) return post();
    return Response.json(
      { id: "thread", messages: [], runtime: { model: "remote" } },
      { headers: { "X-Captain-Chat-Delivery": "queue" } },
    );
  });
  const props = {
    models: [],
    sessionsApi: "/sessions",
    threadId: "thread",
    proposedPrompts: ["Explain"],
    onProposedPromptsConsumed: consumed,
    onSessionHydrated: hydrated,
  };
  return { props, hydrated, consumed };
}

it("only consumes proposals belonging to the accepted submission", async () => {
  let accept!: (response: Response) => void;
  const { props, consumed } = setupQueue(
    () =>
      new Promise((resolve) => {
        accept = resolve;
      }),
  );
  const { rerender } = render(<Chat {...props} />);
  await screen.findByRole("button", { name: "Stop" });
  const textbox = screen.getByRole("textbox");
  const send = screen.getByRole("button", { name: "Send" });
  fireEvent.change(textbox, { target: { value: "Review" } });
  fireEvent.click(send);
  rerender(<Chat {...props} proposedPrompts={["Summarize"]} />);
  accept(Response.json({ status: "queued" }));
  await waitFor(() => expect(textbox).toHaveValue(""));
  expect(consumed).not.toHaveBeenCalled();
  fireEvent.change(textbox, { target: { value: "Continue" } });
  fireEvent.click(send);
  accept(Response.json({ status: "queued" }));
  await waitFor(() => expect(consumed).toHaveBeenCalledOnce());
});

it("queues a message sent with request settings while a turn runs", async () => {
  const posted: unknown[] = [];
  const { props } = setupQueue(async () => Response.json({ status: "queued" }));
  vi.mocked(globalThis.fetch).mockImplementation(async (url, init) => {
    if (String(url).endsWith("/chat"))
      return Response.json({
        state: { status: "running", queued: [], turnId: "turn" },
        capabilities: { steer: false },
      });
    if (String(url).endsWith("/message")) {
      posted.push(JSON.parse(String(init?.body)));
      return Response.json({ status: "queued" });
    }
    return Response.json({ id: "thread", messages: [] }, { headers: { "X-Captain-Chat-Delivery": "queue" } });
  });
  render(<Chat {...props} permissionMode="plan" budget={{ cost: 1 }} />);
  await screen.findByRole("button", { name: "Stop" });
  expect(screen.queryByText(/wait for the current turn/i)).not.toBeInTheDocument();
  const textbox = screen.getByRole("textbox");
  expect(textbox).toBeEnabled();
  fireEvent.change(textbox, { target: { value: "Review" } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(posted).toHaveLength(1));
  expect(posted[0]).toMatchObject({ text: "Review", expectedTurnId: "turn" });
});

it("offers to interrupt the running turn for a queued message it cannot steer", async () => {
  const interrupts: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
    if (String(url).endsWith("/chat"))
      return Response.json({
        state: { status: "running", queued: [{ messageId: "m1", text: "Review" }], turnId: "turn" },
        capabilities: { steer: false },
      });
    if (init?.method === "POST") {
      interrupts.push(String(url));
      return Response.json({});
    }
    return Response.json({ id: "thread", messages: [] }, { headers: { "X-Captain-Chat-Delivery": "queue" } });
  });
  render(<Chat models={[]} sessionsApi="/sessions" threadId="thread" />);
  expect(await screen.findByText("Queued: Review")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Send now" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Interrupt" }));
  await waitFor(() => expect(interrupts.some((url) => url.includes("interrupt"))).toBe(true));
});

it("binds polled sessions and retains proposals after queue failure", async () => {
  const { props, hydrated, consumed } = setupQueue(
    async () => new Response("Queue unavailable", { status: 503 }),
  );
  render(<Chat {...props} />);
  await screen.findByRole("button", { name: "Stop" });
  await waitFor(() => expect(hydrated).toHaveBeenCalledTimes(2));
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Review" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Queue unavailable",
  );
  expect(consumed).not.toHaveBeenCalled();
});
