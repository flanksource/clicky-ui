import { useState } from "react";
import { Button } from "../components/button";
import { UiPlay, UiRefresh, UiRestart, UiStop } from "../icons";
import type { TaskControlAction, TaskSnapshot } from "./TaskSnapshot";

const icons: Record<TaskControlAction, typeof UiPlay> = {
  start: UiPlay,
  stop: UiStop,
  restart: UiRestart,
  drain: UiStop,
  retry: UiRefresh,
};

export function TaskControls({
  target,
  onControl,
  labelSuffix,
  exclude = [],
}: {
  target: TaskSnapshot;
  onControl: (
    action: TaskControlAction,
    target: TaskSnapshot,
  ) => void | Promise<void>;
  labelSuffix?: string;
  /** Actions rendered elsewhere (e.g. by the only child task) and so omitted here. */
  exclude?: readonly TaskControlAction[];
}) {
  const [busy, setBusy] = useState<TaskControlAction | null>(null);
  const [error, setError] = useState("");
  const excludedActions = new Set(exclude);
  const invoke = async (action: TaskControlAction) => {
    setBusy(action);
    setError("");
    try {
      await onControl(action, target);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : `Failed to ${action} task`,
      );
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      {(target.controls ?? []).filter((action) => !excludedActions.has(action)).map((action) => {
        const ControlIcon = icons[action];
        const actionLabel =
          action === "drain"
            ? "Stop after current"
            : action[0]?.toUpperCase() + action.slice(1);
        const label = labelSuffix
          ? `${actionLabel} ${labelSuffix}`
          : actionLabel;
        return (
          <Button
            key={action}
            type="button"
            variant="ghost"
            size="icon"
            aria-label={label}
            title={label}
            disabled={busy !== null}
            onClick={() => void invoke(action)}
          >
            <ControlIcon />
          </Button>
        );
      })}
      {error && (
        <span role="alert" className="text-xs text-red-600">
          {error}
        </span>
      )}
    </>
  );
}
