import { createHash } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { ErrorLogger, Middleware } from "./middleware";

/** What every failed `/__playground` request answers; `normalizeErrorDiagnostics` reads it in the browser. */
export type ErrorEnvelope = {
  error: string;
  hint?: string;
  context?: Record<string, string | number>;
  details?: { label: string; value: string }[];
  stacktrace?: string;
  trace?: string;
  time?: string;
};

/**
 * A failure that knows its HTTP answer. Client mistakes are 4xx and upstream
 * failures 502; anything that is not an `HttpError` is a bug and answers 500.
 */
export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    private readonly fields: Omit<ErrorEnvelope, "error"> = {},
  ) {
    super(message);
  }
  /** The status the playground answers with, where it differs from the failure's own. */
  get responseStatus(): number {
    return this.status;
  }
  /** The hint and diagnostics that go out beside the message. */
  get diagnosticFields(): Omit<ErrorEnvelope, "error"> {
    return this.fields;
  }
}

export function badRequest(message: string): HttpError {
  return new HttpError(message, 400);
}

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Runs a validator from elsewhere over request input, so what it refuses answers 400. */
export function validated<T>(check: () => T): T {
  try {
    return check();
  } catch (error) {
    throw error instanceof HttpError ? error : badRequest(describeError(error));
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function errorEnvelope(error: unknown): { status: number; body: ErrorEnvelope } {
  return error instanceof HttpError
    ? { status: error.responseStatus, body: { error: error.message, ...error.diagnosticFields } }
    : { status: 500, body: { error: describeError(error) } };
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

/** Whether `If-None-Match` names `etag`; GET revalidation compares weakly. */
function matchesEtag(header: string | undefined, etag: string): boolean {
  return Boolean(header?.split(",").some((candidate) => candidate.trim().replace(/^W\//, "") === etag));
}

/**
 * A 200 JSON answer under a strong revision of its body, or a bodyless 304 when
 * the caller already holds that revision. `no-cache` lets the browser keep the
 * body and revalidate it on every request.
 */
export function sendRevisioned(req: IncomingMessage, res: ServerResponse, payload: unknown): void {
  const body = JSON.stringify(payload);
  const etag = `"${createHash("sha256").update(body).digest("base64url")}"`;
  res.setHeader("ETag", etag);
  res.setHeader("Cache-Control", "no-cache");
  if (matchesEtag(req.headers["if-none-match"], etag)) {
    res.statusCode = 304;
    res.end();
    return;
  }
  res.statusCode = 200;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(body);
}

export function sendError(logger: ErrorLogger, res: ServerResponse, error: unknown, label: string): void {
  const { status, body } = errorEnvelope(error);
  logger.error(`[${label}] ${res.req.method} ${status} ${body.error}`);
  // A status can no longer be sent, so fail the transfer rather than end it as complete.
  if (res.headersSent) res.destroy();
  else sendJson(res, status, body);
}

/** A middleware whose failures, thrown or rejected, answer the error envelope. */
export function jsonRoute(
  logger: ErrorLogger,
  label: string,
  handler: (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => void | Promise<void>,
): Middleware {
  return (req, res, next) => {
    new Promise<void>((done) => done(handler(req, res, next))).catch((error: unknown) => sendError(logger, res, error, label));
  };
}

export const DEFAULT_BODY_LIMIT = 10 * 1024 * 1024;

export async function readBody(req: IncomingMessage, { limit = DEFAULT_BODY_LIMIT }: { limit?: number } = {}): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let bytes = 0;
  // Drain an oversized body instead of destroying the socket, so the 413 reaches the client.
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    bytes += buffer.byteLength;
    if (bytes <= limit) chunks.push(buffer);
  }
  if (bytes > limit) throw new HttpError(`request body exceeds the ${limit}-byte limit`, 413);
  return Buffer.concat(chunks);
}

/** The request body as a JSON object; no body reads as `{}`, so missing fields are reported by name. */
export async function readJsonBody(req: IncomingMessage, options: { limit?: number } = {}): Promise<Record<string, unknown>> {
  const raw = (await readBody(req, options)).toString("utf8");
  if (raw === "") return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw badRequest(`request body is not valid JSON (${describeError(error)})`);
  }
  if (!isRecord(parsed)) throw badRequest("request body must be a JSON object");
  return parsed;
}
