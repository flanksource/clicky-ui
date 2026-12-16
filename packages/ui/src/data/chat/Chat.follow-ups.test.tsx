import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Chat } from "./Chat";

afterEach(() => vi.restoreAllMocks());

it("binds polled sessions, explains blocked turns and retains proposals after queue failure", async () => {
  const hydrated = vi.fn();
  const consumed = vi.fn();
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    if (String(url).endsWith("/chat"))
      return Response.json({
        state: { status: "running", queued: [], turnId: "turn" },
        capabilities: { steer: false },
      });
    if (String(url).endsWith("/message"))
      return new Response("Queue unavailable", { status: 503 });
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
