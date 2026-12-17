import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { EDITOR_LINE_HEIGHT, PANE_FOOTER_HEIGHT, rowsToPaneHeight } from "./verticalSplitModel";

const DIVIDER_HEIGHT = 6;
const STORAGE_PREFIX = "v2:";

export interface VerticalSplitProps {
  top: ReactNode;
  bottom: ReactNode;
  /** Top-pane height in pixels, used until the reader drags the divider. */
  defaultTopHeight: number;
  /** Smallest the top pane may be dragged. Defaults to two rows. */
  minTop?: number;
  /** Smallest the bottom pane may be dragged. */
  minBottom?: number;
  /** localStorage key persisting the dragged height. */
  storageKey?: string;
}

/**
 * A vertically stacked, resizable pair of panes.
 *
 * clicky-ui's SplitPane only splits horizontally, and the two editors stack, so
 * the divider here is its own component. Sizing is in pixels rather than a
 * percentage because the useful size of the expression editor is a number of
 * rows, which a percentage of a varying viewport does not express.
 */
export function VerticalSplit({
  top,
  bottom,
  defaultTopHeight,
  minTop = rowsToPaneHeight(2),
  minBottom = 96,
  storageKey,
}: VerticalSplitProps) {
  const container = useRef<HTMLDivElement>(null);
  const [savedSize, setSavedSize] = useState(() => readStored(storageKey));
  const [containerHeight, setContainerHeight] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  useLayoutEffect(() => {
    const element = container.current;
    if (!element) return;
    const measure = () => setContainerHeight(element.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    // Persist the preferred height so opening in a short container does not
    // erase the saved editor space when the container grows again.
    if (storageKey && savedSize?.legacy) {
      persistHeight(storageKey, savedSize.height);
    }
  }, [storageKey, savedSize]);

  const clamp = useCallback(
    (height: number) => {
      const upperBound = containerHeight === null
        ? Infinity
        : Math.max(0, Math.floor(containerHeight - DIVIDER_HEIGHT - minBottom));
      return Math.min(upperBound, Math.max(minTop, Math.round(height)));
    },
    [containerHeight, minTop, minBottom],
  );
  const topHeight = clamp(savedSize?.height ?? defaultTopHeight);

  const commit = useCallback(
    (height: number) => {
      const next = clamp(height);
      setSavedSize({ height: next, legacy: false });
      if (storageKey) persistHeight(storageKey, next);
    },
    [clamp, storageKey],
  );

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const rect = container.current?.getBoundingClientRect();
      if (!rect) return;

      setDragging(true);
      const onMove = (moveEvent: PointerEvent) =>
        commit(moveEvent.clientY - rect.top);
      const onUp = () => {
        setDragging(false);
        document.removeEventListener("pointermove", onMove);
        document.removeEventListener("pointerup", onUp);
      };
      document.addEventListener("pointermove", onMove);
      document.addEventListener("pointerup", onUp);
    },
    [commit],
  );

  // A separator that can only be dragged is unusable without a mouse, and this
  // one gates access to the input editor.
  const onKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const step = event.shiftKey ? EDITOR_LINE_HEIGHT * 5 : EDITOR_LINE_HEIGHT;
      if (event.key === "ArrowUp") {
        event.preventDefault();
        commit(topHeight - step);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        commit(topHeight + step);
      } else if (event.key === "Home") {
        event.preventDefault();
        commit(minTop);
      }
    },
    [commit, topHeight, minTop],
  );

  return (
    <div ref={container} className="flex h-full min-h-0 flex-col">
      <div
        className="min-h-0 shrink-0 overflow-hidden"
        style={{ height: topHeight }}
      >
        {top}
      </div>

      <div
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize the expression editor"
        aria-valuenow={topHeight}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onKeyDown={onKeyDown}
        style={{ height: DIVIDER_HEIGHT }}
        className={`group relative shrink-0 cursor-row-resize bg-border transition-colors hover:bg-primary/40 focus-visible:bg-primary/60 focus-visible:outline-none ${
          dragging ? "bg-primary/60" : ""
        }`}
      >
        {/* A 6px strip is a small target; widen the grab area without moving
            anything by overflowing an invisible band above and below it. */}
        <span className="absolute inset-x-0 -top-1 -bottom-1" />
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">{bottom}</div>
    </div>
  );
}

function persistHeight(key: string, height: number) {
  try {
    window.localStorage.setItem(key, STORAGE_PREFIX + height);
  } catch (error) {
    // The current split remains usable even when the browser cannot save it.
    if (!(error instanceof DOMException && error.name === "QuotaExceededError")) throw error;
  }
}

function readStored(key: string | undefined): { height: number; legacy: boolean } | null {
  if (!key || typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(key);
  if (raw === null) return null;
  const legacy = !raw.startsWith(STORAGE_PREFIX);
  const parsed = Number.parseInt(legacy ? raw : raw.slice(STORAGE_PREFIX.length), 10);
  return Number.isFinite(parsed)
    ? { height: parsed + (legacy ? PANE_FOOTER_HEIGHT : 0), legacy }
    : null;
}
