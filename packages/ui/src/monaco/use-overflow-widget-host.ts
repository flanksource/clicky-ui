import { useEffect, useState } from "react";
import { useFloatingZIndex } from "../overlay/modalStack";

function createHost(zIndex: number): HTMLDivElement {
  const host = document.createElement("div");
  // Monaco's theme variables are scoped to `.monaco-editor`, which the widgets
  // would otherwise lose by living outside the editor's own node.
  host.className = "monaco-editor";
  host.dataset.slot = "monaco-overflow-widgets";
  Object.assign(host.style, { position: "fixed", left: "0", top: "0", overflow: "visible", zIndex: String(zIndex) });
  return host;
}

/**
 * A fixed layer on `document.body` for Monaco's overflow widgets, stacked with
 * the overlay system (`useFloatingZIndex`) so suggestions render above an open
 * modal and below the next one. `null` when not enabled.
 *
 * The node is created during the first render because `@monaco-editor/react`
 * hands Monaco its options once, when the editor is created, and Monaco reads
 * `overflowWidgetsDomNode` only then. Attaching and stacking happen in effects.
 */
export function useOverflowWidgetHost(enabled: boolean): HTMLDivElement | null {
  const floatingZIndex = useFloatingZIndex();
  const [host] = useState(() => (enabled ? createHost(floatingZIndex) : null));

  useEffect(() => {
    if (!host) return;
    document.body.appendChild(host);
    return () => host.remove();
  }, [host]);

  useEffect(() => {
    if (host) host.style.zIndex = String(floatingZIndex);
  }, [host, floatingZIndex]);

  return host;
}
