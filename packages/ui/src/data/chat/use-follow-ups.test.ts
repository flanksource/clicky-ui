import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useFollowUps } from "./use-follow-ups";

afterEach(() => vi.restoreAllMocks());

function setup() {
  const options: Parameters<typeof useFollowUps>[0] = {
    threadId: "session",
    sessionsApi: "/sessions",
    status: "ready",
    paused: false,
    approving: false,
    body: undefined,
    stop: vi.fn(async () => {}),
    sendMessage: vi.fn(async () => {}),
    onSession: vi.fn(),
  };
  const state = { queued: [], revision: "1", status: "idle", turnId: "turn" };
  const read = vi.fn(async () =>
    Response.json({ id: "session", messages: [] }),
  );
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    if (String(url).endsWith("/chat"))
      return Response.json({ state, capabilities: { steer: false } });
    if (String(url).endsWith("/interrupt"))
      return new Response("Interrupt failed", { status: 500 });
    return read();
  });
  return { options, state, read };
}

it("hydrates the first eligible snapshot and retries a revision skipped during SDK error", async () => {
  const { options, state } = setup();
  const { rerender } = renderHook(useFollowUps, { initialProps: options });
  await waitFor(() => expect(options.onSession).toHaveBeenCalledTimes(1));
  state.revision = "2";
  await act(async () => rerender({ ...options, status: "error" }));
  expect(options.onSession).toHaveBeenCalledTimes(1);
  rerender(options);
  await waitFor(() => expect(options.onSession).toHaveBeenCalledTimes(2));
  await act(async () => rerender({ ...options, paused: true }));
  await act(async () => rerender(options));
  expect(options.onSession).toHaveBeenCalledTimes(2);
});

it("discards outstanding reads and suspends hydration until approval settles", async () => {
  const { options, read } = setup();
  let finish!: (response: Response) => void;
  read.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { rerender } = renderHook(useFollowUps, { initialProps: options });
  await waitFor(() => expect(read).toHaveBeenCalledOnce());
  await act(async () =>
    rerender({ ...options, paused: true, approving: true }),
  );
  await act(async () => finish(Response.json({ id: "session", messages: [] })));
  expect(read).toHaveBeenCalledOnce();
  expect(options.onSession).not.toHaveBeenCalled();
  rerender(options);
  await waitFor(() => expect(options.onSession).toHaveBeenCalledOnce());
});

it("invalidates a session read when approval applies before the next render", async () => {
  const { options, read } = setup();
  let finish!: (response: Response) => void;
  read.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { result } = renderHook(useFollowUps, { initialProps: options });
  await waitFor(() => expect(read).toHaveBeenCalledOnce());
  result.current.invalidateSession();
  await act(async () => finish(Response.json({ id: "session", messages: [] })));
  expect(options.onSession).not.toHaveBeenCalled();
});

it("refreshes a paused viewer on a new server revision", async () => {
  const { options } = setup();
  options.paused = true;
  renderHook(useFollowUps, { initialProps: options });
  await waitFor(() => expect(options.onSession).toHaveBeenCalledOnce());
});

it("clears transient poll errors on recovery", async () => {
  const { options } = setup();
  vi.mocked(fetch).mockRejectedValueOnce(new Error("Offline"));
  const { result, rerender } = renderHook(useFollowUps, {
    initialProps: options,
  });
  await waitFor(() => expect(result.current.error?.message).toBe("Offline"));
  rerender({ ...options, status: "streaming" });
  await waitFor(() => expect(result.current.error).toBeUndefined());
});

it("stops local streaming even when the server interrupt fails", async () => {
  const { options } = setup();
  options.status = "streaming";
  const { result } = renderHook(useFollowUps, { initialProps: options });
  act(() => result.current.stop());
  await waitFor(() =>
    expect(result.current.error?.message).toContain("Interrupt failed"),
  );
  expect(options.stop).toHaveBeenCalledOnce();
});

it.each([
  { permissionMode: "default" },
  { budget: { cost: 1 } },
  { toolPolicy: [{ policy: "deny" }] },
])("queues a follow-up sent with request settings %j", async (body) => {
  const { options } = setup();
  const { result } = renderHook(useFollowUps, {
    initialProps: { ...options, body, paused: true },
  });
  await act(async () => {
    await result.current.submit("Continue", []);
  });
  expect(options.sendMessage).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining("/message"),
    expect.objectContaining({ method: "POST" }),
  );
});
