const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function visibleControls(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((element) => {
    const style = window.getComputedStyle(element);
    return !element.hidden && style.display !== "none" && style.visibility !== "hidden";
  });
}

/**
 * Makes Tab go on from the ends of an open dialog to `extra`, and from there
 * back into the dialog, which would otherwise keep it to itself. Returns whether
 * it moved the focus.
 */
export function loopTab(dialog: HTMLElement, extra: HTMLElement, back: boolean): boolean {
  const inside = visibleControls(dialog);
  const outside = visibleControls(extra);
  if (outside.length === 0) return false;
  const loop = [...inside, ...outside];
  // With nothing to stop at inside, the dialog itself has the focus.
  const current = loop.findIndex((element) => element === document.activeElement);
  if (current === -1 && inside.length > 0) return false;
  const edges = back ? [0, inside.length] : [inside.length - 1, loop.length - 1];
  if (current !== -1 && !edges.includes(current)) return false;
  const next = current === -1 && back ? -1 : current + (back ? -1 : 1);
  loop.at(next % loop.length)!.focus();
  return true;
}
