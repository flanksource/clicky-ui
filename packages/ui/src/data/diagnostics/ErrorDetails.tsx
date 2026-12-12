import { useState, type MouseEvent, type ReactNode } from "react";
import { Icon } from "../Icon";
import { cn } from "../../lib/utils";
import { copyText as copyToClipboard } from "../../components/clipboard";
import {
  UiCheck,
  UiChevronRight,
  UiCopy,
  UiDebugStepOver,
  UiMethod,
  UiWarningTriangle,
} from "../../icons";
import {
  compactStackPath,
  isApplicationStackFrame,
  parseDiagnosticsStackTrace,
  parseInlineJsonContextValue,
  reportPageLine,
  type ErrorDiagnostics,
  type ErrorStackFrame,
} from "./error-diagnostics";

export type ErrorDetailsProps = {
  diagnostics: ErrorDiagnostics;
  // Heading above the message. Defaults to "Error"; callers that already know
  // what failed ("Failed to load /api/v1/profile/…") say so instead.
  title?: string;
  // Optional renderer for context values that parse as JSON. Defaults to a
  // CopyBadge with the raw string. MC's playbook view passes a richer JsonView
  // here; smaller consumers (plugin iframes) can leave it unset.
  renderJsonContext?: (entry: { label: string; value: string; data: unknown }) => ReactNode;
  // Controls rendered in the summary row beside Copy, e.g. a retry button.
  // Clicks on them do not toggle the details.
  actions?: ReactNode;
  // Makes the title and message an alert region, so the failure is announced when it appears.
  // The actions and Copy stay outside it: a "Retry" that turns into "Retrying…" is not read out
  // again. Off by default; no markup changes for callers that leave it unset.
  announce?: boolean;
  className?: string;
};

export function ErrorDetails({
  diagnostics,
  title = "Error",
  renderJsonContext,
  actions,
  announce = false,
  className,
}: ErrorDetailsProps) {
  // A message-only error has nothing to expand, so it renders without the toggle.
  const expandable = hasExpandableContent(diagnostics);
  const Root = expandable ? "details" : "div";
  const Summary = expandable ? "summary" : "div";
  return (
    <Root className={cn("@container/error-details group min-w-0 rounded-md border border-destructive/30 bg-destructive/5", className)} data-error-details="">
      <Summary className={cn("flex list-none flex-wrap items-start gap-2 p-3", expandable && "cursor-pointer")}>
        <Icon icon={UiWarningTriangle} className="mt-0.5 shrink-0 text-destructive" />
        <div className="min-w-0 flex-1" {...(announce ? { role: "alert" } : {})}>
          <div className="break-words text-sm font-semibold text-destructive">{title}</div>
          <div className="mt-1 whitespace-pre-wrap break-words text-sm text-destructive">
            {diagnostics.message}
          </div>
        </div>
        <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-3 text-xs font-medium text-muted-foreground @sm/error-details:w-auto">
          {actions && (
            // Swallow the click so a summary-row action does not open or close the details.
            <span className="inline-flex" onClick={(event) => event.preventDefault()}>
              {actions}
            </span>
          )}
          <CopyDiagnosticsButton diagnostics={diagnostics} title={title} />
          {expandable && (
            <span className="inline-flex items-center gap-1 hover:text-foreground">
              <span className="group-open:hidden">More details</span>
              <span className="hidden group-open:inline">Less details</span>
              <Icon
                icon={UiChevronRight}
                className="shrink-0 transition-transform group-open:rotate-90"
              />
            </span>
          )}
        </div>
      </Summary>
      {expandable && <ErrorDetailsBody diagnostics={diagnostics} renderJsonContext={renderJsonContext} />}
    </Root>
  );
}

function hasExpandableContent(d: ErrorDiagnostics): boolean {
  return !!(d.trace || d.time || d.stacktrace || d.context.length > 0 || d.details?.length);
}

function CopyDiagnosticsButton({ diagnostics, title }: { diagnostics: ErrorDiagnostics; title: string }) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const copyDiagnostics = async (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      await copyToClipboard(diagnosticReport(diagnostics, title));
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };
  return (
    <button
      type="button"
      aria-label={COPY_ARIA_LABEL[copyState]}
      title="Copy message, trace, time, context, and stack trace"
      className="inline-flex items-center gap-1 hover:text-foreground"
      onClick={(event) => void copyDiagnostics(event)}
    >
      <Icon icon={copyState === "copied" ? UiCheck : UiCopy} />
      <span aria-live="polite">{COPY_TEXT[copyState]}</span>
    </button>
  );
}

const COPY_ARIA_LABEL = { idle: "Copy error details", copied: "Copied", failed: "Copy failed" } as const;
const COPY_TEXT = { idle: "Copy", copied: "Copied", failed: "Copy failed" } as const;

function ErrorDetailsBody({
  diagnostics,
  renderJsonContext,
}: {
  diagnostics: ErrorDiagnostics;
  renderJsonContext: ErrorDetailsProps["renderJsonContext"];
}) {
  return (
    <div className="grid gap-3 border-t border-destructive/20 p-3 pt-2">
      {(diagnostics.trace || diagnostics.time) && (
        <div className="flex min-w-0 flex-wrap gap-2">
          {diagnostics.trace && (
            <CopyBadge label="Trace" value={diagnostics.trace} className="max-w-full" />
          )}
          {diagnostics.time && (
            <span className="inline-flex max-w-full items-center overflow-hidden rounded-md border border-border bg-background/80 text-xs">
              <span className="shrink-0 bg-muted px-2 py-1 font-medium text-muted-foreground">
                Time
              </span>
              <span className="min-w-0 truncate px-2 py-1 font-mono text-foreground">
                {diagnostics.time}
              </span>
            </span>
          )}
        </div>
      )}
      {diagnostics.context.length > 0 && (
        <ErrorContext context={diagnostics.context} renderJsonContext={renderJsonContext} />
      )}
      {diagnostics.details?.map((detail) => (
        <DetailSection key={detail.label} label={detail.label} copyValue={detail.value}>
          {/* break-all because a response body is one long token as often
              as not, and pre-wrap alone only breaks on whitespace. */}
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-2 font-mono text-xs leading-5 text-foreground">
            {detail.value}
          </pre>
        </DetailSection>
      ))}
      {diagnostics.stacktrace && (
        <DetailSection label="Stack trace" copyValue={diagnostics.stacktrace}>
          <PrettyStackTrace stacktrace={diagnostics.stacktrace} />
        </DetailSection>
      )}
    </div>
  );
}

function ErrorContext({
  context,
  renderJsonContext,
}: {
  context: ErrorDiagnostics["context"];
  renderJsonContext: ErrorDetailsProps["renderJsonContext"];
}) {
  const scalarContext = context.filter(([, value]) => !parseInlineJsonContextValue(value));
  const jsonContext = context
    .map(([label, value]) => ({ label, value, data: parseInlineJsonContextValue(value) }))
    .filter((entry): entry is { label: string; value: string; data: unknown } => entry.data !== null);
  return (
    <div className="min-w-0">
      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Context
      </div>
      {scalarContext.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {scalarContext.map(([label, value]) => (
            <CopyBadge key={`${label}:${value}`} label={label} value={value} />
          ))}
        </div>
      )}
      {jsonContext.length > 0 && (
        <div className="mt-2 grid gap-2">
          {jsonContext.map((entry) =>
            renderJsonContext ? (
              <span key={`${entry.label}:${entry.value}`}>{renderJsonContext(entry)}</span>
            ) : (
              <CopyBadge key={`${entry.label}:${entry.value}`} label={entry.label} value={entry.value} />
            ),
          )}
        </div>
      )}
    </div>
  );
}

function DetailSection({
  label,
  copyValue,
  children,
}: {
  label: string;
  copyValue: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex min-w-0 items-center justify-between gap-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </div>
        <button
          type="button"
          onClick={() => copyText(copyValue)}
          className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <Icon icon={UiCopy} />
          copy
        </button>
      </div>
      {children}
    </div>
  );
}

function diagnosticReport(diagnostics: ErrorDiagnostics, title: string): string {
  const lines = [`${title}: ${diagnostics.message}`];
  const page = reportPageLine();
  if (page) lines.push(page);
  if (diagnostics.trace) lines.push(`Trace: ${diagnostics.trace}`);
  if (diagnostics.time) lines.push(`Time: ${diagnostics.time}`);
  if (diagnostics.context.length > 0) {
    lines.push(
      "",
      "Context:",
      ...diagnostics.context.map(([label, value]) => `${label}: ${value}`),
    );
  }
  for (const detail of diagnostics.details ?? []) {
    lines.push("", `${detail.label}:`, detail.value);
  }
  if (diagnostics.stacktrace) {
    lines.push("", "Stack trace:", diagnostics.stacktrace);
  }
  return lines.join("\n");
}

export function PrettyStackTrace({ stacktrace }: { stacktrace: string }) {
  const parsed = parseDiagnosticsStackTrace(stacktrace);
  if (parsed.frames.length === 0) {
    return (
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-3 font-mono text-xs leading-5 text-foreground">
        {stacktrace}
      </pre>
    );
  }

  return (
    <div className="max-h-96 min-h-40 overflow-auto rounded-md border border-border bg-background p-2">
      <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">error</span>
          <span>{parsed.frames.length} frames</span>
        </div>
      </div>
      {parsed.headline && (
        <div className="mb-2 rounded-md bg-destructive/5 px-2 py-1.5 font-mono text-[11px] leading-4 text-destructive">
          {parsed.headline}
        </div>
      )}
      <div className="space-y-0.5">
        {keyStackFrames(parsed.frames).map(({ key, frame, position }) => (
          <StackFrameRow key={key} frame={frame} index={position} />
        ))}
      </div>
      {parsed.unparsed.length > 0 && (
        <pre className="mt-2 whitespace-pre-wrap rounded bg-muted p-2 font-mono text-[11px] leading-4 text-muted-foreground">
          {parsed.unparsed.join("\n")}
        </pre>
      )}
    </div>
  );
}

// Recursive stacks repeat identical frames, so the key carries the occurrence count rather than the array index.
function keyStackFrames(frames: ErrorStackFrame[]) {
  const seen = new Map<string, number>();
  return frames.map((frame, position) => {
    const base = `${frame.file}:${frame.line}:${frame.functionName}`;
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return { key: `${base}#${occurrence}`, frame, position };
  });
}

function StackFrameRow({ frame, index }: { frame: ErrorStackFrame; index: number }) {
  const appFrame = isApplicationStackFrame(frame.file);
  return (
    <button
      type="button"
      onClick={() => copyText(frame.raw)}
      title="Copy stack frame"
      className={[
        "block w-full rounded px-1.5 py-1 text-left hover:bg-accent/50",
        appFrame ? "text-foreground" : "text-muted-foreground",
      ].join(" ")}
    >
      <div className="flex min-w-0 items-start gap-1.5">
        <Icon
          icon={appFrame ? UiMethod : UiDebugStepOver}
          className="mt-0.5 shrink-0 text-[11px]"
        />
        <div className="min-w-0">
          <div className="break-all font-mono text-[11px] font-semibold leading-4">
            <span className="mr-2 text-[10px] font-normal opacity-60">#{index + 1}</span>
            {frame.functionName || "unknown function"}
            <span className="ml-2 text-[10px] font-normal opacity-80">
              {compactStackPath(frame.file)}:{frame.line}
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}

/** Wrapping keeps the whole value on screen, so the label block has to stretch to match it. */
const COPY_BADGE_LAYOUT = {
  clipped: { frame: "items-center overflow-hidden", label: "", value: "truncate", icon: "" },
  wrapped: {
    frame: "items-stretch",
    label: "flex items-center",
    value: "whitespace-normal break-all",
    icon: "self-center",
  },
} as const;

export function CopyBadge({
  label,
  value,
  className = "",
  wrap = false,
}: {
  label: string;
  value: string;
  className?: string;
  /** Lets a long value run onto further lines instead of being clipped to one. */
  wrap?: boolean;
}) {
  const layout = COPY_BADGE_LAYOUT[wrap ? "wrapped" : "clipped"];
  return (
    <button
      type="button"
      onClick={() => copyText(value)}
      title={`Copy ${label}`}
      className={[
        "inline-flex max-w-full rounded-md border border-border bg-background/80 text-left text-xs hover:border-primary/40 hover:bg-background",
        layout.frame,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <span
        className={["shrink-0 bg-muted px-2 py-1 font-medium text-muted-foreground", layout.label]
          .filter(Boolean)
          .join(" ")}
      >
        {label}
      </span>
      <span className={["min-w-0 px-2 py-1 font-mono text-foreground", layout.value].join(" ")}>{value}</span>
      <Icon
        icon={UiCopy}
        className={["mr-1.5 h-3 w-3 shrink-0 text-muted-foreground", layout.icon].filter(Boolean).join(" ")}
      />
    </button>
  );
}

function copyText(value: string) {
  if (typeof navigator !== "undefined" && navigator.clipboard) {
    void navigator.clipboard.writeText(value);
  }
}
