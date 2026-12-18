import type { ParsedThreadFrame } from "./jvm-stacktrace";
import type { FrameSource } from "./FrameSourceWindow.utils";
import { StackFrameRow, type StackFrameActions, type StackFramePartRenderer } from "./StackFrameRow";

// JvmFrameSourceResolver returns a source window for a frame, or undefined when
// no source is available (a missing class must never blank out the frame). Used
// to augment the rendered thread dump with decompiled source in place. Shares
// its return shape with StackTraceSourceResolver so one resolver can serve both
// the thread-dump and the exception surfaces.
export type JvmFrameSourceResolver = (frame: ParsedThreadFrame) => FrameSource | undefined;

export type JvmStackTraceProps = {
  frames: ParsedThreadFrame[];
  /** Show short method names with the full path on hover, preserving source and monitor rows. */
  compact?: boolean;
  hideRuntimeOnly?: boolean;
  className?: string;
  /** Optional resolver that supplies inline source under each frame. */
  resolveSource?: JvmFrameSourceResolver;
  /** Trailing per-frame actions, revealed on hover/focus. */
  frameActions?: StackFrameActions;
};

const compactPart: StackFramePartRenderer = (part, frame) => {
  if (part === "class") return null;
  if (part === "location") {
    return <span className="ml-auto font-mono text-[11px] text-muted-foreground">{frame.location}</span>;
  }
  return (
    <span className="min-w-0 break-all font-mono text-xs font-medium" title={frame.functionName}>
      {frame.displayName || frame.functionName}
    </span>
  );
};

// JvmStackTrace renders a parsed thread dump: frames plus the lock/monitor
// annotation entries interleaved with them. It is a bare frame list — the
// thread's own header, state badge and controls belong to the surrounding card
// (see ThreadCard / DiagnosticsDetailPanel). Frames render through the shared
// StackFrameRow, so they match an exception stack trace exactly.
export function JvmStackTrace({
  frames,
  compact = false,
  hideRuntimeOnly = false,
  className,
  resolveSource,
  frameActions,
}: JvmStackTraceProps) {
  const visibleFrames = hideRuntimeOnly
    ? frames.filter((frame) => frame.kind !== "frame" || !frame.runtime)
    : frames;

  if (visibleFrames.length === 0) return null;
  const occurrences = new Map<string, number>();

  return (
    <div className={className}>
      {visibleFrames.map((frame, index) => {
        const identity = JSON.stringify([
          frame.kind, frame.functionName, frame.file, frame.line, frame.location, frame.annotationText,
        ]);
        const occurrence = (occurrences.get(identity) ?? 0) + 1;
        occurrences.set(identity, occurrence);
        const resolved = resolveSource?.(frame);
        // `line` stays the frame's own — see the note in RenderedStackTrace.
        const { line: _ignored, ...source } = resolved ?? {};
        const withSource = resolved ? { ...frame, ...source } : frame;
        return (
          <StackFrameRow
            key={`${identity}:${occurrence}`}
            frame={withSource}
            index={index}
            {...(compact ? { renderFramePart: compactPart } : {})}
            {...(frameActions ? { frameActions } : {})}
          />
        );
      })}
    </div>
  );
}
