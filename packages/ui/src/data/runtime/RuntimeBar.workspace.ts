import { UiServer } from "../../icons";
import type { StaticIconComponent } from "../Icon";
import type { SpecRuntimeModeOption } from "./runtime-mode";

// A substrate backend is offered beside api | agent | cli | cmux in the mode
// menu, but it is not a `spec.mode`: picking one writes
// `sandbox: {mode: substrate, backend}` and keeps a mode the backend serves,
// since captain runs the whole run, in that mode, inside the environment.
export const WORKSPACE_SANDBOX_MODE = "substrate";
// Hosted runs either call a provider API directly or run in a workspace.
export const HOSTED_RUNTIME_MODES = ["api"];
const WORKSPACE_MODE_PREFIX = "workspace:";

export type RuntimeBarWorkspace = {
  /** The substrate backend written to `sandbox.backend`. */
  name: string;
  label?: string | undefined;
  title?: string | undefined;
  icon?: StaticIconComponent | undefined;
  /** Runtime modes the backend serves; absent means every mode. */
  modes?: string[] | undefined;
  /** Why the workspace cannot be picked right now; it is listed but disabled. */
  unavailableReason?: string | undefined;
};

/** The workspace with its catalog compatibility folded into `unavailableReason`. */
export function withCatalogAvailability(
  workspace: RuntimeBarWorkspace,
  available: SpecRuntimeModeOption[],
): RuntimeBarWorkspace {
  if (
    workspace.unavailableReason ||
    !workspace.modes?.length ||
    workspace.modes.some((id) => available.some((entry) => entry.id === id))
  ) {
    return workspace;
  }
  return {
    ...workspace,
    unavailableReason: `${workspace.label ?? workspace.name} serves ${workspace.modes.join(", ")}, none of which the runtime catalog offers.`,
  };
}

// The read shape of a value's `sandbox`. It is not a field of RuntimeBarValue:
// each host's spec types its own sandbox, usually with a narrower mode union,
// and a wider field here would make the bar's value unassignable to that spec.
export type RuntimeBarSandbox =
  | string
  | { mode?: string | undefined; backend?: string | undefined };

export function sandboxOf(value: object): RuntimeBarSandbox | undefined {
  const sandbox = (value as { sandbox?: unknown }).sandbox;
  if (sandbox === undefined || typeof sandbox === "string") return sandbox;
  if (typeof sandbox === "object" && sandbox !== null) {
    return sandbox as RuntimeBarSandbox;
  }
  throw new Error(
    `Expected sandbox to be a selector or an object, got ${JSON.stringify(sandbox)}`,
  );
}

/** The workspace a sandbox runs in, or undefined for a local sandbox. */
export function workspaceForSandbox(
  workspaces: RuntimeBarWorkspace[],
  sandbox: RuntimeBarSandbox | undefined,
): RuntimeBarWorkspace | undefined {
  const ref = typeof sandbox === "string" ? { mode: sandbox } : sandbox;
  if (ref?.mode !== WORKSPACE_SANDBOX_MODE) return undefined;
  if (!ref.backend) return { name: "", label: "Workspace" };
  return (
    workspaces.find((workspace) => workspace.name === ref.backend) ?? {
      name: ref.backend,
    }
  );
}

export function workspaceModeOption(
  workspace: RuntimeBarWorkspace,
): SpecRuntimeModeOption {
  const label = workspace.label ?? workspace.name;
  return {
    id: WORKSPACE_MODE_PREFIX + workspace.name,
    label,
    icon: workspace.icon ?? UiServer,
    title:
      workspace.title ??
      (workspace.name
        ? `Run in the ${workspace.name} substrate workspace`
        : "Run in the default substrate workspace"),
    ...(workspace.unavailableReason
      ? {
          availability: {
            state: "unsupported" as const,
            reason: workspace.unavailableReason,
          },
        }
      : {}),
  };
}

/** The backend a mode-menu id selects, or undefined for a catalog mode. */
export function workspaceNameForModeId(id: string): string | undefined {
  return id.startsWith(WORKSPACE_MODE_PREFIX)
    ? id.slice(WORKSPACE_MODE_PREFIX.length)
    : undefined;
}

// A host that passes workspaces runs specs whose sandbox accepts
// `{mode: substrate, backend}`, which is what makes the cast hold.
export function withWorkspaceSandbox<T extends object>(
  value: T,
  backend: string,
): T {
  const sandbox = sandboxOf(value);
  const current =
    typeof sandbox === "object" && sandbox.mode === WORKSPACE_SANDBOX_MODE
      ? sandbox
      : {};
  return {
    ...value,
    sandbox: { ...current, mode: WORKSPACE_SANDBOX_MODE, backend },
  } as T;
}

export function withoutWorkspaceSandbox<T extends object>(value: T): T {
  const next: T & { sandbox?: unknown } = { ...value };
  delete next.sandbox;
  return next;
}

/** The mode a run keeps when it moves into the workspace. */
export function workspaceRuntimeMode(
  workspace: RuntimeBarWorkspace,
  current: string,
  available: SpecRuntimeModeOption[],
): string {
  if (!workspace.modes?.length || workspace.modes.includes(current)) {
    return current;
  }
  const mode = workspace.modes.find((id) =>
    available.some((entry) => entry.id === id),
  );
  if (!mode) {
    throw new Error(
      `Workspace ${JSON.stringify(workspace.name)} serves ${workspace.modes.join(", ")}, none of which the runtime catalog offers`,
    );
  }
  return mode;
}
