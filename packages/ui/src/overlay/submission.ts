import type { ReactNode } from "react";

export type ModalSubmissionResult<T> =
  | { status: "success"; value: T }
  | { status: "rejected"; error: string }
  | { status: "unknown"; error?: string };

/**
 * Sends a write. Return a rejection when the server confirms that it failed; a
 * throw leaves the outcome unknown. `progress` replaces the pending message.
 */
export type SubmissionRequest<T> = (
  progress: (message: ReactNode) => void,
) => Promise<ModalSubmissionResult<T>>;

export const unknownOutcome = "Submission outcome unknown";
export const unknownError = `${unknownOutcome}. Check whether the change was applied before retrying.`;
export const rejectedError =
  "The previous submission was rejected. Review your saved values and try again.";

/** Settles a request. A throw is an unknown outcome: the write may have been committed. */
export async function settleSubmission<T>(
  request: SubmissionRequest<T>,
  progress: (message: ReactNode) => void = () => {},
): Promise<ModalSubmissionResult<T>> {
  try {
    return await request(progress);
  } catch (error) {
    return error instanceof Error && error.message
      ? { status: "unknown", error: error.message }
      : { status: "unknown" };
  }
}

export function submissionError(
  result: Exclude<ModalSubmissionResult<unknown>, { status: "success" }>,
): string {
  if (result.status === "rejected") return result.error || rejectedError;
  return result.error ? `${unknownError} ${result.error}` : unknownError;
}
