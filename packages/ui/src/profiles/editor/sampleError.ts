/** The codes the profile service's sample endpoints put on a JSON error. */
export const SAMPLE_EXPIRED = "sample_expired";
export const PAYLOAD_TOO_LARGE = "payload_too_large";

/** A failed sample request as the profile service describes it. */
export type SampleError = {
  message: string;
  code?: string;
  hint?: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Reads a sample endpoint's error body. The service answers with JSON
 * (`{error, code, hint}`); anything else is plain text, which is then the
 * message as it stands.
 */
export function parseSampleError(body: string): SampleError {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return { message: body };
  }
  if (!isRecord(parsed) || typeof parsed.error !== "string") return { message: body };
  return {
    message: parsed.error,
    ...(typeof parsed.code === "string" ? { code: parsed.code } : {}),
    ...(typeof parsed.hint === "string" && parsed.hint ? { hint: parsed.hint } : {}),
  };
}
