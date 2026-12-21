import {
  WORKSPACE_SANDBOX_MODE,
  type RuntimeBarWorkspace,
} from "../runtime/RuntimeBar.workspace";
import type { SpecRuntimeSandboxCatalog } from "./SpecRuntimeEditor/types";

/** The substrate backends a sandbox catalog serves, as runtime bar workspaces. */
export function workspacesFromSandboxCatalog(
  catalog: SpecRuntimeSandboxCatalog | undefined,
): RuntimeBarWorkspace[] {
  return (catalog?.kinds ?? [])
    .filter((kind) => kind.kind === WORKSPACE_SANDBOX_MODE)
    .flatMap((kind) =>
      (kind.backends ?? []).map((backend) => ({
        name: backend.name,
        ...(kind.modes?.length ? { modes: kind.modes } : {}),
      })),
    );
}
