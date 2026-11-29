import { stringify } from "yaml";
import { CodeBlock } from "../../CodeBlock";
import { ResolutionTrace } from "./ResolutionTrace";
import type { RuntimeProfileResolutionState } from "./types";

/** The runtime server's authoritative answer for the selected record: its
 *  effective spec as YAML, and the order the server applied layers in. */
export function ResolutionPreview({
  state,
}: {
  state: RuntimeProfileResolutionState;
}) {
  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-sm font-semibold">
          Resolved by runtime server
        </h2>
        <StatusLabel status={state.status} />
      </div>
      {state.status === "error" ? (
        <div
          role="alert"
          className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {state.error}
        </div>
      ) : state.status === "loading" || !state.result ? (
        <p className="text-sm text-muted-foreground">
          Waiting for an authoritative response.
        </p>
      ) : (
        <>
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Effective spec
            </h3>
            <CodeBlock
              language="yaml"
              source={stringify(state.result.resolved.spec)}
              copyable
            />
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Server order
            </h3>
            <ResolutionTrace trace={state.result.resolved.trace} />
          </div>
        </>
      )}
    </div>
  );
}

function StatusLabel({
  status,
}: {
  status: RuntimeProfileResolutionState["status"];
}) {
  if (status === "resolved") {
    return (
      <span className="text-xs font-medium text-emerald-600">Resolved</span>
    );
  }
  if (status === "error") {
    return <span className="text-xs font-medium text-destructive">Failed</span>;
  }
  return (
    <span className="text-xs font-medium text-muted-foreground">
      Resolving…
    </span>
  );
}
