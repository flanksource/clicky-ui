import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

/** The login a connection uses, as the connections service answers it (`GET {apiBase}/connections/signin`). */
export type ConnectionSignInStatus = {
  state: "signed_in" | "required" | "unknown" | "unsupported" | "pending" | "failed";
  user?: string;
  message?: string;
  /** Signs in from a terminal, for when the browser cannot. */
  command?: string;
};

type StartedSignIn = { id: string; url: string };

/** What the control shows: the last status, or a sign-in the person is finishing at `url`. */
export type ConnectionSignInView = ConnectionSignInStatus & { url?: string };

export const SIGN_IN_POLL_MS = 2000;

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  if (!response.ok) {
    throw Object.assign(new Error((await response.text()).trim() || `${response.status} ${response.statusText}`), {
      status: response.status,
    });
  }
  return (await response.json()) as T;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function fetchStatus(base: string, connection: string): Promise<ConnectionSignInStatus> {
  try {
    return await request<ConnectionSignInStatus>(`${base}?ref=${encodeURIComponent(connection)}`);
  } catch (error) {
    // A service from before sign-in has no such route.
    const missing = (error as { status?: number }).status === 404;
    return missing ? { state: "unsupported" } : { state: "unknown", message: messageOf(error) };
  }
}

async function pollSignIn(base: string, connection: string, id: string): Promise<ConnectionSignInStatus> {
  try {
    return await request<ConnectionSignInStatus>(`${base}/${encodeURIComponent(id)}?ref=${encodeURIComponent(connection)}`);
  } catch (error) {
    return { state: "failed", message: messageOf(error) };
  }
}

// openTab opens the sign-in's tab before its address is known. It must be called
// by the click itself, or the browser refuses it: null, and the link is the way in.
function openTab(): Window | null {
  const tab = window.open("about:blank", "_blank");
  if (tab) tab.opener = null;
  return tab;
}

async function startSignIn(base: string, connection: string, tab: Window | null): Promise<StartedSignIn> {
  try {
    const started = await request<StartedSignIn>(base, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ref: connection }),
    });
    if (tab) tab.location.href = started.url;
    return started;
  } catch (error) {
    tab?.close();
    throw error;
  }
}

/** The service can be on this machine, so a browser that says it is offline still asks. */
const LOCAL = { networkMode: "always", retry: false } as const;

/**
 * Checks the login `connection` uses when it is picked, and signs in again.
 * `view` is undefined until the first answer, and for a connection that uses no
 * login. Needs a react-query QueryClientProvider, and a `key` per connection: a
 * sign-in under way belongs to the one it was started for.
 */
export function useConnectionSignIn(apiBase: string, connection: string) {
  const client = useQueryClient();
  const base = `${apiBase}/connections/signin`;
  const statusKey = ["connection-sign-in", base, connection];
  const status = useQuery({
    ...LOCAL,
    queryKey: statusKey,
    queryFn: () => fetchStatus(base, connection),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const start = useMutation({ ...LOCAL, mutationFn: (tab: Window | null) => startSignIn(base, connection, tab) });
  const id = start.data?.id;
  const poll = useQuery({
    ...LOCAL,
    queryKey: [...statusKey, "poll", id],
    enabled: id !== undefined,
    queryFn: async () => {
      const polled = await pollSignIn(base, connection, id ?? "");
      // Only a check says who signed in.
      if (polled.state === "signed_in") await client.invalidateQueries({ queryKey: statusKey, exact: true });
      return polled;
    },
    gcTime: 0,
    refetchOnWindowFocus: false,
    // The person is in the other tab until it is finished.
    refetchIntervalInBackground: true,
    refetchInterval: (query) => (!query.state.data || query.state.data.state === "pending" ? SIGN_IN_POLL_MS : false),
  });

  return {
    view: signInView({ status: status.data, started: start.data, polled: poll.data, error: start.error }),
    check: () => void status.refetch(),
    signIn: () => start.mutate(openTab()),
    cancel: start.reset,
  };
}

function signInView({
  status,
  started,
  polled,
  error,
}: {
  status: ConnectionSignInStatus | undefined;
  started: StartedSignIn | undefined;
  polled: ConnectionSignInStatus | undefined;
  error: unknown;
}): ConnectionSignInView | undefined {
  if (error) return { state: "failed", message: messageOf(error) };
  if (started && (!polled || polled.state === "pending")) return { state: "pending", url: started.url };
  if (started && polled?.state === "failed") return polled;
  return status?.state === "unsupported" ? undefined : status;
}
