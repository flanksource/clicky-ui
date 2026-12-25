/**
 * The one HTTP client for the playground's JSON routes. A failure is an
 * {@link ApiError} carrying what `ActionError` shows and copies: the server's
 * own envelope (hint, context, details), the request and the raw body.
 */
import { normalizeErrorDiagnostics, type ErrorDiagnostics } from "@flanksource/clicky-ui";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly diagnostics: ErrorDiagnostics,
  ) {
    super(diagnostics.message);
  }
}

export const errorMessage = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause));
export const asError = (cause: unknown): Error => (cause instanceof Error ? cause : new Error(String(cause)));

export const jsonBody = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export type RequestOptions = {
  /** Who is asking, for network and parse failures: "<subject> failed: ...". */
  subject?: string;
  /** The message for an answer that is not JSON at all. */
  nonJson?: (status: number) => string;
  /** Returns why a successful answer is not the expected shape, or undefined when it is. */
  invalid?: (value: unknown) => string | undefined;
};

const NON_JSON = () => "The playground API returned a non-JSON response. Start a live playground server.";

/** Reads `response` as JSON and fails with its diagnostics unless it is a successful one. */
export async function readJson<T>(
  response: Response,
  { url, method = "GET", subject = "Playground request", nonJson = NON_JSON, invalid }: RequestOptions & { url: string; method?: string },
): Promise<T> {
  const body = await response.text();
  const contentType = response.headers.get("content-type") ?? "Missing";
  const context: Array<[string, string]> = [["Method", method], ["Endpoint", url], ["Status", String(response.status)], ["Content type", contentType]];
  const details = [{ label: "Response", value: body }];
  const fail = (message: string) => new ApiError(response.status, { message, context, details });
  if (!contentType.includes("application/json")) throw fail(nonJson(response.status));
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch (cause) {
    throw fail(`${subject} returned invalid JSON: ${errorMessage(cause)}`);
  }
  if (!response.ok) {
    const fallback = `${method} ${url} failed (${response.status})`;
    const diagnostics = normalizeErrorDiagnostics(value, fallback) ?? { message: fallback, context: [] };
    throw new ApiError(response.status, { ...diagnostics, context: [...diagnostics.context, ...context], details: [...(diagnostics.details ?? []), ...details] });
  }
  const problem = invalid?.(value);
  if (problem) throw fail(problem);
  return value as T;
}

/** `fetch` that reports a network failure as an {@link ApiError}; an abort stays an abort. */
export async function send(url: string, init?: RequestInit, subject = "Playground request"): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (cause) {
    const error = asError(cause);
    if (error.name === "AbortError" || init?.signal?.aborted) throw cause;
    throw new ApiError(0, { ...normalizeErrorDiagnostics(error)!, message: `${subject} failed: ${error.message}`, context: [["Method", init?.method ?? "GET"], ["Endpoint", url]] });
  }
}

export async function requestJson<T>(url: string, init?: RequestInit, options: RequestOptions = {}): Promise<T> {
  const response = await send(url, init, options.subject);
  return readJson<T>(response, { ...options, url, method: init?.method ?? "GET" });
}
