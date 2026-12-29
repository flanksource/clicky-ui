import { Button } from "../components/button";
import { QueryClientFallback } from "../components/query-client-fallback";
import { UiCheckFilled, UiWarningCircleFilled } from "../icons";
import { useConnectionSignIn, type ConnectionSignInView } from "./useConnectionSignIn";

/**
 * The login a picked connection uses, under its picker: who is signed in, or a
 * way to sign in again in another tab. Renders nothing for a connection that
 * uses no login.
 */
export function ConnectionSignIn({ apiBase, connection }: { apiBase: string; connection: string }) {
  return (
    <QueryClientFallback>
      <PickedConnectionSignIn key={connection} apiBase={apiBase} connection={connection} />
    </QueryClientFallback>
  );
}

function PickedConnectionSignIn({ apiBase, connection }: { apiBase: string; connection: string }) {
  const { view, check, signIn, cancel } = useConnectionSignIn(apiBase, connection);
  if (!view) return null;
  return <ConnectionSignInStatusView view={view} onSignIn={signIn} onCheck={check} onCancel={cancel} />;
}

export type ConnectionSignInStatusViewProps = {
  view: ConnectionSignInView;
  onSignIn: () => void;
  onCheck: () => void;
  onCancel: () => void;
};

export function ConnectionSignInStatusView({ view, onSignIn, onCheck, onCancel }: ConnectionSignInStatusViewProps) {
  if (view.state === "signed_in") {
    return (
      <p role="status" className="mt-1.5 flex items-center gap-1.5 text-xs text-muted-foreground">
        <UiCheckFilled size={14} className="shrink-0 text-emerald-600" />
        {view.user ? `Signed in as ${view.user}` : "Signed in"}
      </p>
    );
  }
  if (view.state === "pending") {
    return (
      <div role="status" className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>
          Finish signing in in the other tab, or{" "}
          <a href={view.url} target="_blank" rel="noopener noreferrer" className="text-primary underline">
            open the sign-in page
          </a>
          .
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    );
  }
  const unknown = view.state === "unknown";
  return (
    <div role="status" className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
      <span className="flex min-w-0 items-start gap-1.5">
        <UiWarningCircleFilled size={14} className="mt-px shrink-0 text-amber-600" />
        <span className="min-w-0 break-words">
          {unknown ? "The login could not be checked" : view.state === "failed" ? "Signing in failed" : "Sign in to use this connection"}
          {view.message ? `: ${view.message}` : ""}
        </span>
      </span>
      <Button type="button" variant="outline" size="sm" onClick={unknown ? onCheck : onSignIn}>
        {view.state === "required" ? "Sign in" : "Try again"}
      </Button>
      {view.command ? <code className="w-full break-all text-muted-foreground">or run: {view.command}</code> : null}
    </div>
  );
}
