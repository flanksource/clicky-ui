import type {
  CaptainPromptDetail,
  CaptainPromptSummary,
} from "./captain-client";
import type { LinterResult } from "../../../packages/ui/src/data/lint/types";
import type { GavelEndpoint } from "./gavel-launch-server";
import { normalizeErrorDiagnostics, type ErrorDiagnostics } from "../../../packages/ui/src/data/diagnostics/error-diagnostics";
import { describeError, HttpError } from "./http";

export type LaunchSnapshot = {
  metadata: {
    executionId: string;
    revision: number;
    ended?: string;
    labels?: Record<string, string>;
  };
  status: { state: string; running: boolean };
  lint?: LinterResult[];
  error?: string;
};

/** A Gavel request that failed, keeping Gavel's status; a Gavel crash (500) is an upstream failure, so it answers 502. */
export class LaunchHttpError extends HttpError {
  diagnostics?: ErrorDiagnostics;
  constructor(status: number, message: string) {
    super(message, status);
  }
  override get responseStatus(): number {
    return this.status === 500 ? 502 : this.status;
  }
  override get diagnosticFields() {
    if (!this.diagnostics) return {};
    const { context, details, stacktrace, trace, time } = this.diagnostics;
    return { context: Object.fromEntries(context), ...(details ? { details } : {}), ...(stacktrace ? { stacktrace } : {}), ...(trace ? { trace } : {}), ...(time ? { time } : {}) };
  }
}

/** Gavel's raw answer; only a Gavel that cannot be reached is an error here. */
export async function gavelFetch(endpoint: GavelEndpoint, path: string, init?: RequestInit): Promise<Response> {
  let baseURL: string;
  try {
    baseURL = await endpoint.url();
  } catch (cause) {
    throw new LaunchHttpError(502, describeError(cause));
  }
  const url = new URL(path, baseURL);
  if (url.origin !== new URL(baseURL).origin) throw new HttpError(`${JSON.stringify(path)} is not a path on Gavel at ${baseURL}`, 400);
  try {
    return await fetch(url, init);
  } catch (cause) {
    throw new LaunchHttpError(502, `Cannot reach Gavel at ${baseURL}: ${describeError(cause)}`);
  }
}

/** The one JSON request to Gavel: a non-2xx or non-JSON answer throws a `LaunchHttpError` carrying what Gavel said. */
export async function gavelRequest<T>(endpoint: GavelEndpoint, path: string, init?: RequestInit): Promise<T> {
  const response = await gavelFetch(endpoint, path, init);
  const body = await response.text();
  const context = async (): Promise<Array<[string, string]>> => [["Endpoint", new URL(path, await endpoint.url()).href], ["Method", init?.method ?? "GET"], ["Status", String(response.status)], ["Content type", response.headers.get("content-type") ?? "Missing"]];
  const fail = async (message: string, status: number, diagnostics?: ErrorDiagnostics): Promise<never> => {
    const error = new LaunchHttpError(status, message);
    error.diagnostics = { ...diagnostics, message, context: [...(diagnostics?.context ?? []), ...await context()], details: [...(diagnostics?.details ?? []), { label: "Response", value: body }], stacktrace: diagnostics?.stacktrace ?? error.stack ?? message };
    throw error;
  };
  if (!response.headers.get("content-type")?.includes("application/json"))
    return fail(`Gavel returned a non-JSON response (HTTP ${response.status}) from ${path}`, 502);
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    return fail(`Gavel returned invalid JSON (HTTP ${response.status}) from ${path}`, 502);
  }
  if (!response.ok) {
    const diagnostics = normalizeErrorDiagnostics(value, `Gavel returned ${response.status}`);
    return fail(diagnostics?.message ?? `Gavel returned ${response.status}`, response.status, diagnostics ?? undefined);
  }
  return value as T;
}

export class LaunchClient {
  constructor(
    readonly endpoint: GavelEndpoint,
    readonly workspace: string,
  ) {}
  private json<T>(path: string, init?: RequestInit): Promise<T> {
    return gavelRequest<T>(this.endpoint, path, init);
  }
  prepare(workspace = this.workspace): Promise<{ preparationId: string; directory: string }> {
    return this.json("/api/launch/prepare", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ workspace: { cwd: workspace } }),
    });
  }
  prompts(preparationId: string): Promise<{ prompts: CaptainPromptSummary[] }> {
    return this.json(
      `/api/launch/prompts?preparationId=${encodeURIComponent(preparationId)}`,
    );
  }
  prompt(
    preparationId: string,
    id: string,
  ): Promise<{
    prompt: CaptainPromptDetail;
    variablesSchema: Record<string, unknown>;
  }> {
    return this.json(
      `/api/launch/prompts?preparationId=${encodeURIComponent(preparationId)}&prompt=${encodeURIComponent(id)}`,
    );
  }
  start(key: string, body: unknown): Promise<{ executionId: string }> {
    return this.json("/api/launch/lint", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify(body),
    });
  }
  run(id: string): Promise<LaunchSnapshot> {
    return this.json(`/api/runs/${encodeURIComponent(id)}`);
  }
  async find(association: string): Promise<LaunchSnapshot | undefined> {
    const result = await this.json<{ runs: LaunchSnapshot[] }>(
      `/api/runs?label.playgroundAssociation=${encodeURIComponent(association)}`,
    );
    if (result.runs.length > 1)
      throw new Error(
        "multiple executions belong to one playground association",
      );
    return result.runs[0];
  }
}
