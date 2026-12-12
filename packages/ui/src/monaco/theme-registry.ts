import { useEffect, useSyncExternalStore } from "react";
import { useResolvedTheme } from "../hooks/use-theme";

// Monaco has one theme for the whole page, and @monaco-editor/react calls
// `setTheme` with its `theme` prop every time an editor mounts. If each editor
// passed only its own preference, an editor with none would reset the theme an
// earlier editor asked for. So every editor reads the same resolved theme from
// here: the most recently mounted explicit request, else the clicky default.
type ThemeRequest = { theme: string };
const requests: ThemeRequest[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const activeRequest = () => requests.at(-1)?.theme ?? null;

/**
 * The Monaco theme an editor should hand `@monaco-editor/react`.
 *
 * `requested` is a theme the host defined with `monaco.editor.defineTheme` (or
 * a built-in). Without one the theme follows clicky-ui's `ThemeProvider`
 * (`vs-dark` or `vs`). Because Monaco's theme is global, the result is shared:
 * when several editors disagree, the one mounted (or changed) last wins, and the
 * others render with that theme rather than resetting it.
 */
export function useMonacoTheme(requested?: string): string {
  const resolved = useResolvedTheme();
  const active = useSyncExternalStore(subscribe, activeRequest, activeRequest);

  useEffect(() => {
    if (!requested) return;
    const request: ThemeRequest = { theme: requested };
    requests.push(request);
    emit();
    return () => {
      requests.splice(requests.indexOf(request), 1);
      emit();
    };
  }, [requested]);

  return active ?? requested ?? (resolved === "dark" ? "vs-dark" : "vs");
}
