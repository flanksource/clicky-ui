import { describe, expect, it } from "vitest";
import { PAYLOAD_TOO_LARGE, parseSampleError } from "./sampleError";

describe("parseSampleError", () => {
  it("reads the message, code and hint of the service's JSON error", () => {
    const body = JSON.stringify({
      error: "the mapping preview request is larger than the 2.0M limit",
      code: PAYLOAD_TOO_LARGE,
      hint: "Send fewer or smaller rows.",
      context: { limitBytes: 2097152 },
    });
    expect(parseSampleError(body)).toEqual({
      message: "the mapping preview request is larger than the 2.0M limit",
      code: PAYLOAD_TOO_LARGE,
      hint: "Send fewer or smaller rows.",
    });
  });

  it("keeps a plain-text body as the message", () => {
    expect(parseSampleError("column x: invalid jsonpath")).toEqual({ message: "column x: invalid jsonpath" });
  });

  it("keeps a JSON body that carries no error string as the message, rather than inventing one", () => {
    const body = JSON.stringify({ status: "failed" });
    expect(parseSampleError(body)).toEqual({ message: body });
  });
});
