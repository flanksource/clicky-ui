import { useLayoutEffect, useState } from "react";

/**
 * Observes an element's rendered size. An unmeasured element (before first
 * layout, or jsdom) reports 0 by 0, which callers treat as "not known yet" rather
 * than as a empty box.
 */
export function useElementSize(): {
  ref: (node: HTMLElement | null) => void;
  width: number;
  height: number;
} {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    if (!node) return;
    const measure = () => {
      const box = node.getBoundingClientRect();
      const width = Math.round(box.width);
      const height = Math.round(box.height);
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };
    measure();
    // Absent in jsdom and older browsers, where the first measurement stands.
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  return { ref: setNode, ...size };
}
