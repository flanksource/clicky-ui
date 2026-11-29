import { useLayoutEffect, useState } from "react";

/**
 * Observes an element's rendered height. An unmeasured element (before first
 * layout, or jsdom) reports 0, which callers treat as "not known yet" rather
 * than as a zero-height box.
 */
export function useElementHeight(): {
  ref: (node: HTMLElement | null) => void;
  height: number;
} {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    if (!node) return;
    const measure = () => setHeight(Math.round(node.getBoundingClientRect().height));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  return { ref: setNode, height };
}
