import type { ProfileWizardDraft } from "../wizard/profileWizardModel";
import { useUnwrapPreviews, type RulePreview, type UnwrapRuleDraft } from "./useUnwrapPreviews";

const KIND_LABELS: Record<string, string> = { key_values: "Key/values", json: "JSON" };

export function UnwrapPreviewList({ draft, rules }: { draft: ProfileWizardDraft; rules: UnwrapRuleDraft[] }) {
  const state = useUnwrapPreviews(draft);
  return (
    <div data-unwrap-previews className="mt-2 space-y-2">
      {state.status === "loading" ? <p className="text-xs text-muted-foreground">Previewing the rules against the source…</p> : null}
      {state.status === "error" ? <Failure message={state.message} /> : null}
      {state.status === "ready"
        ? rules.map((rule, index) => {
            const preview = state.previews[index];
            return preview ? <UnwrapPreviewCard key={index} rule={rule} preview={preview} sampled={state.sampled} /> : null;
          })
        : null}
    </div>
  );
}

function UnwrapPreviewCard({ rule, preview, sampled }: { rule: UnwrapRuleDraft; preview: RulePreview; sampled: number }) {
  const field = typeof rule.field === "string" && rule.field !== "" ? rule.field : "(no field)";
  const kind = typeof rule.as === "string" ? (KIND_LABELS[rule.as] ?? rule.as) : "";
  return (
    <div data-unwrap-preview={field} className="rounded-md border bg-muted/30 p-2 text-xs">
      <div className="mb-1 font-medium">
        {field}
        {kind ? <span className="font-normal text-muted-foreground"> as {kind}</span> : null}
      </div>
      {preview.status === "invalid" ? <Failure message={preview.error ?? "the server returned no error text"} /> : null}
      {preview.status === "missing" ? (
        <p className="text-muted-foreground">None of the {sampled} sampled rows carries this field.</p>
      ) : null}
      {preview.status === "applied" || preview.status === "failed" ? (
        <>
          <p className="mb-1 text-muted-foreground">Sampled row {preview.row + 1}</p>
          <div className="grid gap-2 @md:grid-cols-2">
            <Value heading="Now" value={preview.before} />
            {preview.status === "applied" ? (
              <Value heading="After unwrapping" value={preview.after} />
            ) : (
              <Failure message={preview.error ?? "the server returned no error text"} />
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

function Value({ heading, value }: { heading: string; value: unknown }) {
  return (
    <div className="min-w-0">
      <div className="mb-0.5 text-muted-foreground">{heading}</div>
      <pre className="max-h-40 overflow-auto rounded bg-background p-1.5 font-mono">{JSON.stringify(value, null, 2)}</pre>
    </div>
  );
}

function Failure({ message }: { message: string }) {
  return (
    <p role="alert" className="text-destructive">
      {message}
    </p>
  );
}
