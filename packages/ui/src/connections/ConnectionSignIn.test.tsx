import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectionSignIn } from "./ConnectionSignIn";
import { SIGN_IN_POLL_MS, type ConnectionSignInStatus } from "./useConnectionSignIn";

const BASE = "/api/v1/connections/signin";
const BETA = "connection://faro/beta";
const PROD = "connection://faro/production";
const LOGIN = "https://beta.example.com/authorize?state=1";
const EXPIRED: ConnectionSignInStatus = { state: "required", message: "Your login has expired", command: "faro auth login" };

const at = (ref: string, id = "") => `GET ${BASE}${id}?ref=${encodeURIComponent(ref)}`;
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

/** Answers each request with the next of its replies, repeating the last. */
function serve(replies: Record<string, Array<() => Response | Promise<Response>>>) {
  const requests: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const key = `${init?.method ?? "GET"} ${String(input)}`;
      requests.push(key);
      const queue = replies[key];
      if (!queue) throw new Error(`unexpected request ${key}`);
      return (queue.length > 1 ? queue.shift()! : queue[0]!)();
    }),
  );
  return requests;
}

function stubTab() {
  const tab = { opener: window, location: { href: "about:blank" }, close: vi.fn() };
  const open = vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
  return { tab, open };
}

const settle = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("ConnectionSignIn", () => {
  it("signs in again in a tab opened by the click, and says who signed in once it is finished", async () => {
    const { tab, open } = stubTab();
    const requests = serve({
      [at(BETA)]: [() => json(EXPIRED), () => json({ state: "signed_in", user: "ada@example.com" })],
      [`POST ${BASE}`]: [() => json({ id: "s1", url: LOGIN, expiresAt: "2030-01-01T00:00:00Z" })],
      [at(BETA, "/s1")]: [() => json({ state: "pending" }), () => json({ state: "signed_in" })],
    });
    render(<ConnectionSignIn apiBase="/api/v1" connection={BETA} />);
    await settle();
    expect(screen.getByRole("status")).toHaveTextContent("Your login has expired");
    expect(screen.getByText("or run: faro auth login")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(open).toHaveBeenCalledOnce();
    expect(tab.opener).toBeNull();
    await settle();
    expect(tab.location.href).toBe(LOGIN);
    expect(screen.getByRole("link", { name: "open the sign-in page" })).toHaveAttribute("href", LOGIN);

    await settle(SIGN_IN_POLL_MS / 2);
    expect(screen.getByRole("status")).toHaveTextContent("Finish signing in");
    await settle(SIGN_IN_POLL_MS);
    expect(screen.getByRole("status")).toHaveTextContent("Signed in as ada@example.com");
    const asked = requests.length;
    await settle(SIGN_IN_POLL_MS * 3);
    expect(requests).toHaveLength(asked);
  });

  it("gives the link when the browser refuses the tab", async () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    serve({ [at(BETA)]: [() => json(EXPIRED)], [`POST ${BASE}`]: [() => json({ id: "s1", url: LOGIN })] });
    render(<ConnectionSignIn apiBase="/api/v1" connection={BETA} />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await settle();
    expect(screen.getByRole("link", { name: "open the sign-in page" })).toHaveAttribute("href", LOGIN);
  });

  it("closes the tab and says why when a sign-in cannot start here", async () => {
    const { tab } = stubTab();
    serve({
      [at(BETA)]: [() => json(EXPIRED)],
      [`POST ${BASE}`]: [() => new Response("sign in on the machine this server runs on\n", { status: 409 })],
    });
    render(<ConnectionSignIn apiBase="/api/v1" connection={BETA} />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await settle();
    expect(tab.close).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent("Signing in failed: sign in on the machine this server runs on");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("offers another check, not a sign-in, when the login could not be checked", async () => {
    const { open } = stubTab();
    serve({ [at(BETA)]: [() => json({ state: "unknown", message: "no route to host" }), () => json({ state: "signed_in" })] });
    render(<ConnectionSignIn apiBase="/api/v1" connection={BETA} />);
    await settle();
    expect(screen.getByRole("status")).toHaveTextContent("The login could not be checked: no route to host");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect(screen.getByRole("status")).toHaveTextContent("Signed in");
    expect(open).not.toHaveBeenCalled();
  });

  it("drops what it was told of the connection picked before", async () => {
    let answerBeta: (response: Response) => void = () => {};
    serve({
      [at(BETA)]: [() => new Promise<Response>((resolve) => (answerBeta = resolve))],
      [at(PROD)]: [() => json({ state: "signed_in", user: "prod-user" })],
    });
    const { rerender } = render(<ConnectionSignIn apiBase="/api/v1" connection={BETA} />);
    rerender(<ConnectionSignIn apiBase="/api/v1" connection={PROD} />);
    await settle();
    answerBeta(json(EXPIRED));
    await settle();
    expect(screen.getByRole("status")).toHaveTextContent("Signed in as prod-user");
  });

  it("stops asking once cancelled or gone", async () => {
    stubTab();
    const requests = serve({
      [at(BETA)]: [() => json(EXPIRED)],
      [`POST ${BASE}`]: [() => json({ id: "s1", url: LOGIN })],
      [at(BETA, "/s1")]: [() => json({ state: "pending" })],
    });
    const { unmount } = render(<ConnectionSignIn apiBase="/api/v1" connection={BETA} />);
    await settle();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await settle();
    const polls = () => requests.filter((asked) => asked === at(BETA, "/s1")).length;
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await settle();
    const before = polls();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    await settle(SIGN_IN_POLL_MS * 2);
    expect(polls()).toBe(before);

    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await settle(SIGN_IN_POLL_MS);
    unmount();
    const asked = requests.length;
    await settle(SIGN_IN_POLL_MS * 3);
    expect(requests).toHaveLength(asked);
  });

  it.each([
    ["uses no login", () => json({ state: "unsupported" })],
    ["is served by a service without sign-in", () => new Response("404 page not found", { status: 404 })],
  ])("shows nothing for a connection that %s", async (_, reply) => {
    serve({ [at(BETA)]: [reply] });
    const { container } = render(<ConnectionSignIn apiBase="/api/v1" connection={BETA} />);
    await settle();
    expect(container).toBeEmptyDOMElement();
  });
});
