import { useCallback, useEffect, useRef, useState } from "react";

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

// openTab opens the sign-in's tab while the click still allows it, before its
// address is known. Null when the browser refuses: the link is then the way in.
function openTab(): Window | null {
  const tab = window.open("about:blank", "_blank");
  if (tab) tab.opener = null;
  return tab;
}

/**
 * Checks the login the connection `ref` names uses, on mount and whenever `ref`
 * changes, and signs in again. `view` is undefined until the first answer, and
 * for a connection that uses no login.
 */
export function useConnectionSignIn(apiBase: string, ref: string) {
  const [answer, setAnswer] = useState<{ ref: string; view: ConnectionSignInView }>();
  const [pending, setPending] = useState<{ ref: string; id: string; url: string }>();
  // The ref on screen: an answer for an earlier one is dropped.
  const current = useRef(ref);
  current.current = ref;
  const base = `${apiBase}/connections/signin`;

  const show = useCallback((forRef: string, view: ConnectionSignInView) => {
    if (current.current === forRef) setAnswer({ ref: forRef, view });
  }, []);

  const check = useCallback(async () => {
    try {
      show(ref, await request<ConnectionSignInStatus>(`${base}?ref=${encodeURIComponent(ref)}`));
    } catch (error) {
      // A service from before sign-in has no such route.
      const missing = (error as { status?: number }).status === 404;
      show(ref, missing ? { state: "unsupported" } : { state: "unknown", message: messageOf(error) });
    }
  }, [base, ref, show]);

  useEffect(() => {
    setPending(undefined);
    if (ref) void check();
  }, [check, ref]);

  useEffect(() => {
    if (!pending) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      let status: ConnectionSignInStatus;
      try {
        status = await request(`${base}/${encodeURIComponent(pending.id)}?ref=${encodeURIComponent(pending.ref)}`);
      } catch (error) {
        status = { state: "failed", message: messageOf(error) };
      }
      if (stopped) return;
      if (status.state === "pending") {
        timer = setTimeout(() => void poll(), SIGN_IN_POLL_MS);
        return;
      }
      setPending(undefined);
      show(pending.ref, status);
      // Only a check says who signed in.
      if (status.state === "signed_in") void check();
    };
    timer = setTimeout(() => void poll(), SIGN_IN_POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [base, check, pending, show]);

  const signIn = useCallback(async () => {
    const tab = openTab();
    try {
      const started = await request<StartedSignIn>(base, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ref }),
      });
      if (current.current !== ref) {
        tab?.close();
        return;
      }
      if (tab) tab.location.href = started.url;
      setPending({ ref, ...started });
    } catch (error) {
      tab?.close();
      show(ref, { state: "failed", message: messageOf(error) });
    }
  }, [base, ref, show]);

  const cancel = useCallback(() => setPending(undefined), []);

  let view: ConnectionSignInView | undefined;
  if (pending?.ref === ref) view = { state: "pending", url: pending.url };
  else if (answer?.ref === ref && answer.view.state !== "unsupported") view = answer.view;
  return { view, check, signIn, cancel };
}
