import {
  Component,
  useId,
  useMemo,
  useState,
  type ErrorInfo,
  type ReactElement,
  type ReactNode,
} from "react";
import { ErrorDetails } from "../data/diagnostics/ErrorDetails";
import {
  normalizeErrorDiagnostics,
  reportPageLine,
  type ErrorDiagnostics,
} from "../data/diagnostics/error-diagnostics";
import { Icon } from "../data/Icon";
import { UiCheck, UiCopy, UiWarningTriangle } from "../icons";
import { cn } from "../lib/utils";
import { Button } from "./button";

export type ErrorWrapperProps = {
  children: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  /**
   * Resets the boundary when any entry changes (compared with `Object.is`)
   * after it has caught an error, like react-error-boundary's `resetKeys`.
   * Pass the route's pathname so navigating away from a crashed page recovers
   * it. A change that arrives together with the crash does not reset.
   */
  resetKeys?: readonly unknown[];
  /** Called after `resetKeys` changed and the boundary retried its children. */
  onReset?: (change: ResetChange) => void;
  /**
   * `"page"` (default) takes the whole viewport in a `<main>` landmark — for a
   * root boundary. `"inline"` fills the region it sits in with a `<section>`,
   * so a boundary inside an app's content area keeps the surrounding chrome
   * usable and does not nest a second `<main>`.
   */
  variant?: "page" | "inline";
  /** Render host-specific recovery actions without replacing ancestors of this boundary. */
  renderFallback?: (failure: {
    error: Error;
    componentStack: string | null;
    /** The same diagnostics the default fallback renders, ready for {@link ErrorDetails}. */
    diagnostics: ErrorDiagnostics;
    report: string;
    reset: () => void;
  }) => ReactNode;
};

type ResetChange = { previous: readonly unknown[]; next: readonly unknown[] };

type ErrorWrapperState = {
  error: Error | null;
  componentStack: string | null;
  /** `resetKeys` as of the render that caught `error`. */
  errorResetKeys: readonly unknown[] | null;
  lastReset: ResetChange | null;
};

const CLEARED = { error: null, componentStack: null, errorResetKeys: null } as const;

function sameKeys(previous: readonly unknown[], next: readonly unknown[]): boolean {
  return previous.length === next.length && previous.every((key, index) => Object.is(key, next[index]));
}

export class ErrorWrapper extends Component<
  ErrorWrapperProps,
  ErrorWrapperState
> {
  override state: ErrorWrapperState = { ...CLEARED, lastReset: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  static getDerivedStateFromProps(
    props: ErrorWrapperProps,
    state: ErrorWrapperState,
  ): Partial<ErrorWrapperState> | null {
    if (state.error === null) return null;
    const next = props.resetKeys ?? [];
    if (state.errorResetKeys === null) return { errorResetKeys: next };
    if (sameKeys(state.errorResetKeys, next)) return null;
    return { ...CLEARED, lastReset: { previous: state.errorResetKeys, next } };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    this.setState({ componentStack: errorInfo.componentStack ?? null });
    this.props.onError?.(error, errorInfo);
  }

  override componentDidUpdate(_prevProps: ErrorWrapperProps, prevState: ErrorWrapperState) {
    if (this.state.lastReset !== null && this.state.lastReset !== prevState.lastReset) {
      this.props.onReset?.(this.state.lastReset);
    }
  }

  override render(): ReactElement {
    if (this.state.error) {
      if (this.props.renderFallback)
        return (
          <>
            {this.props.renderFallback({
              error: this.state.error,
              componentStack: this.state.componentStack,
              diagnostics: errorDiagnostics(this.state.error, this.state.componentStack),
              report: errorReport(this.state.error, this.state.componentStack),
              reset: () => this.setState(CLEARED),
            })}
          </>
        );
      return (
        <ErrorFallback
          error={this.state.error}
          componentStack={this.state.componentStack}
          variant={this.props.variant ?? "page"}
        />
      );
    }
    return <>{this.props.children}</>;
  }
}

type CopyState = "idle" | "copied" | "failed";

function copyStatusMessage(copyState: CopyState): string {
  if (copyState === "copied") return "Error details copied to clipboard.";
  if (copyState === "failed") {
    return "Clipboard access failed. Expand the error details to copy individual values.";
  }
  return "";
}

function ErrorFallback({
  error,
  componentStack,
  variant,
}: {
  error: Error;
  componentStack: string | null;
  variant: "page" | "inline";
}) {
  const titleId = useId();
  const Root = variant === "page" ? "main" : "section";
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const diagnostics = useMemo(
    () => errorDiagnostics(error, componentStack),
    [componentStack, error],
  );

  const copyDetails = async () => {
    if (!navigator.clipboard?.writeText) {
      setCopyState("failed");
      return;
    }
    try {
      await navigator.clipboard.writeText(errorReport(error, componentStack));
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
  };

  return (
    <Root
      data-slot="error-wrapper"
      role="alert"
      aria-labelledby={titleId}
      className={cn(
        "flex w-full items-center justify-center bg-background p-density-6 text-foreground",
        variant === "page" ? "min-h-dvh" : "min-h-48",
      )}
    >
      <div className="w-full max-w-3xl">
        <div className="mb-density-4 flex items-start gap-density-3">
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive">
            <Icon icon={UiWarningTriangle} className="size-6" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wide text-destructive">
              Unexpected application error
            </p>
            <h1
              id={titleId}
              className="mt-density-1 text-2xl font-semibold tracking-tight"
            >
              Something went wrong
            </h1>
            <p className="mt-density-2 break-words text-sm text-muted-foreground">
              {diagnostics.message}
            </p>
          </div>
        </div>

        <div className="mb-density-3 flex items-center gap-density-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void copyDetails()}
          >
            <Icon icon={copyState === "copied" ? UiCheck : UiCopy} />
            {/* Distinct from ErrorDetails' own "Copy error details" control
                below: this copies the page-level report (URL, user agent,
                React component stack), and two identically named buttons in
                one view are ambiguous to assistive tech. */}
            {copyState === "copied" ? "Copied" : "Copy error report"}
          </Button>
          <span
            aria-live="polite"
            className={cn(
              "text-xs",
              copyState === "failed"
                ? "text-destructive"
                : "text-muted-foreground",
            )}
          >
            {copyStatusMessage(copyState)}
          </span>
        </div>

        <ErrorDetails diagnostics={diagnostics} />
      </div>
    </Root>
  );
}

function errorDiagnostics(
  error: Error,
  componentStack: string | null,
): ErrorDiagnostics {
  const diagnostics = normalizeErrorDiagnostics(
    error,
    "An unexpected error was thrown without a message.",
  );
  if (!diagnostics) {
    throw new Error("ErrorWrapper could not normalize the captured error");
  }

  const cause =
    error.cause === undefined
      ? []
      : [["cause", String(error.cause)] as [string, string]];
  const reactStack = componentStack?.trim();
  return {
    ...diagnostics,
    context: [...diagnostics.context, ...cause],
    ...(reactStack
      ? {
          stacktrace: [
            diagnostics.stacktrace,
            "React component stack:",
            reactStack,
          ]
            .filter(Boolean)
            .join("\n\n"),
        }
      : {}),
  };
}

function errorReport(error: Error, componentStack: string | null) {
  const lines = [
    `Error: ${error.message || "An unexpected error was thrown without a message."}`,
  ];
  if (error.name !== "Error") lines.push(`Type: ${error.name}`);
  if (error.cause !== undefined) lines.push(`Cause: ${String(error.cause)}`);
  const page = reportPageLine();
  if (page) lines.push(page);
  if (typeof navigator !== "undefined" && navigator.userAgent) {
    lines.push(`User agent: ${navigator.userAgent}`);
  }
  lines.push(`Time: ${new Date().toISOString()}`);
  if (error.stack) lines.push("", "Stack trace:", error.stack);
  if (componentStack?.trim()) {
    lines.push("", "React component stack:", componentStack.trim());
  }
  return lines.join("\n");
}
