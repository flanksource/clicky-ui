import { useCallback, useEffect, useRef, type RefObject } from "react";

export type ChecklistFocusOptions = {
  /**
   * Value that changes whenever the checklist state changes (the progress object). Each change is
   * a chance to apply a pending `requestFocus()`.
   */
  trigger: unknown;
  /** Unresolved control to focus, searched inside the container. */
  nextSelector?: string;
  /** Nearest ancestor of the control that is aligned at the top. */
  headerSelector?: string;
  /** Nearest ancestor of the header that receives `offsetProperty`. */
  sheetSelector?: string;
  /** CSS custom property set on the sheet to the header's offset inside it (px), e.g. for sticky layouts. */
  offsetProperty?: string;
};

export type ChecklistFocus<E extends HTMLElement> = {
  containerRef: RefObject<E | null>;
  /** Call from the handler that records a result; the next `trigger` change then moves focus. */
  requestFocus: () => void;
};

/**
 * After a checklist result is recorded, scrolls the next unresolved item's header to the top of the
 * scroll area and focuses its first pending control without letting the browser scroll. The request is
 * consumed by the first `trigger` change after it; when no unresolved control exists nothing moves.
 * Defaults match the manual-runner markup: `header .verdict button[aria-pressed="false"]` inside
 * `.report-sheet`, with the header's offset written to `--step-offset`.
 */
export function useChecklistFocus<E extends HTMLElement = HTMLDivElement>({
  trigger,
  nextSelector = 'header .verdict button[aria-pressed="false"]',
  headerSelector = "header",
  sheetSelector = ".report-sheet",
  offsetProperty = "--step-offset",
}: ChecklistFocusOptions): ChecklistFocus<E> {
  const containerRef = useRef<E | null>(null);
  const requested = useRef(false);
  const requestFocus = useCallback(() => {
    requested.current = true;
  }, []);

  const latest = useRef({ nextSelector, headerSelector, sheetSelector, offsetProperty });
  useEffect(() => {
    latest.current = { nextSelector, headerSelector, sheetSelector, offsetProperty };
  });

  useEffect(() => {
    if (!requested.current) return;
    requested.current = false;
    const { nextSelector, headerSelector, sheetSelector, offsetProperty } = latest.current;
    const next = containerRef.current?.querySelector<HTMLElement>(nextSelector);
    const header = next?.closest<HTMLElement>(headerSelector);
    const sheet = header?.closest<HTMLElement>(sheetSelector);
    if (!next || !header || !sheet) return;
    const offset = header.getBoundingClientRect().top - sheet.getBoundingClientRect().top;
    sheet.style.setProperty(offsetProperty, `${offset}px`);
    next.focus({ preventScroll: true });
    header.scrollIntoView({ block: "start" });
  }, [trigger]);

  return { containerRef, requestFocus };
}
