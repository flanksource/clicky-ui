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

it("binds polled sessions, explains blocked turns and retains proposals after queue failure", async () => {
  const { props, hydrated, consumed } = setupQueue(
    async () => new Response("Queue unavailable", { status: 503 }),
  );
  const { rerender } = render(<Chat {...props} permissionMode="plan" />);
  await screen.findByRole("button", { name: "Stop" });
  expect(screen.getByText(/wait for the current turn/i)).toBeVisible();
  await waitFor(() => expect(hydrated).toHaveBeenCalledTimes(2));
  rerender(<Chat {...props} />);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Review" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Queue unavailable",
  );
  expect(consumed).not.toHaveBeenCalled();
});
