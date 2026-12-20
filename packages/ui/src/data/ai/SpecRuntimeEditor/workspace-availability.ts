import type { RuntimeBarWorkspace } from "../../runtime/RuntimeBar.workspace";
import type { AISpecRuntimeValue } from "../SpecRuntimeEditor.model";
import { workspaceIsolates } from "./update";

export function withIsolatorAvailability(
  workspaces: RuntimeBarWorkspace[],
  spec: AISpecRuntimeValue,
): RuntimeBarWorkspace[] {
  if (!workspaceIsolates(spec)) return workspaces;
  return workspaces.map((workspace) => ({
    ...workspace,
    unavailableReason:
      workspace.unavailableReason ??
      `${workspace.label ?? workspace.name} materializes its own working tree, so it cannot be combined with the checkout or worktree set in Workspace.`,
  }));
}
