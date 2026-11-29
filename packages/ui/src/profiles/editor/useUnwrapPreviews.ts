import { useEffect, useMemo, useState } from "react";
import { fetchJSON } from "../connections/connectionBrowserModel";
import { defaultParamValues } from "../elasticsearch/esQueryBuilderForm";
import { profileApiPath } from "../profileApi";
import { sampleRequestProfile } from "../query/jsonPathSample";
import type { ProfileWizardDraft } from "../wizard/profileWizardModel";

/** A rule as the draft holds it; the server decides what is valid. */
export type UnwrapRuleDraft = { field?: unknown; as?: unknown };

/** What the server's unwrap did, or raised, for one rule (otel/span RulePreview). */
export type RulePreview = {
  rule: UnwrapRuleDraft;
  status: "applied" | "failed" | "missing" | "invalid";
  row: number;
  before?: unknown;
  after?: unknown;
  error?: string;
};

export type UnwrapPreviewState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; previews: RulePreview[]; sampled: number };

const DEBOUNCE_MS = 400;

/**
 * What each of the draft's unwrap rules does to its field, asked of the server.
 *
 * Unwrap runs only there (the provider's span.Unwrap), so a sample's rows come
 * back already unwrapped and cannot show the field as the backend holds it. The
 * server reads the same documents with the rules left out and runs the rules
 * itself; the editor shows the answer and applies nothing. It re-asks when the
 * draft's source changes, without a new sample.
 */
export function useUnwrapPreviews(draft: ProfileWizardDraft): UnwrapPreviewState {
  const profile = useMemo(() => sampleRequestProfile(draft), [draft]);
  const params = defaultParamValues(draft.params);
  const body = profile ? JSON.stringify({ profile, params }) : null;
  const [state, setState] = useState<UnwrapPreviewState>({ status: "idle" });

  useEffect(() => {
    if (body === null) {
      setState({ status: "idle" });
      return;
    }
    const controller = new AbortController();
    setState({ status: "loading" });
    const timer = setTimeout(() => {
      fetchJSON<{ previews: RulePreview[]; sampled: number }>(profileApiPath("profile/sample/unwrap"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: controller.signal,
      }).then(
        (result) => {
          if (!controller.signal.aborted) setState({ status: "ready", previews: result.previews, sampled: result.sampled });
        },
        (error: unknown) => {
          if (!controller.signal.aborted) {
            setState({ status: "error", message: error instanceof Error ? error.message : String(error) });
          }
        },
      );
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [body]);

  return state;
}
