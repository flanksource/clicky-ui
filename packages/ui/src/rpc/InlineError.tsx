import { Button } from "../components/button";
import { ErrorDetails } from "../data/diagnostics/ErrorDetails";
import { Icon } from "../data/Icon";
import { UiPlay, UiRefresh } from "../icons";
import { operationErrorDiagnostics } from "./operationErrorDiagnostics";

export type InlineErrorProps = {
  title: string;
  error: unknown;
  className?: string;
  runNow?: {
    onClick: () => void;
    loading?: boolean;
  };
  /** Shows "Retry" in the error's own action row, e.g. to refetch a failed load. */
  onRetry?: () => void;
  /** The retry is in flight: "Retry" is disabled and reads "Retrying…". Ignored without `onRetry`. */
  retrying?: boolean;
};

/**
 * An inline failure card. Its title and message are a `role="alert"` region, so a failed load is
 * announced once, like `ActionError`; the action row (Retry, Run now, Copy) is outside it, so a
 * label that changes while retrying is not announced again. `className` applies to the card.
 */
export function InlineError({ title, error, className, runNow, onRetry, retrying = false }: InlineErrorProps) {
  const retry = onRetry && (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onRetry}
      loading={retrying}
      loadingLabel={retrying ? "Retrying…" : undefined}
    >
      <Icon icon={UiRefresh} />
      Retry
    </Button>
  );
  const run = runNow && (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={runNow.onClick}
      loading={runNow.loading ?? false}
      loadingLabel={runNow.loading ? "Running…" : undefined}
    >
      <Icon icon={UiPlay} />
      Run now
    </Button>
  );
  return (
    <ErrorDetails
      announce
      title={title}
      diagnostics={operationErrorDiagnostics(error)}
      {...(className ? { className } : {})}
      actions={retry && run ? <span className="inline-flex flex-wrap items-center gap-2">{retry}{run}</span> : retry || run}
    />
  );
}
