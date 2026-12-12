import { createContext, createElement, useContext, type ComponentType, type ReactNode } from "react";

/** What evaluating an expression against one row reports back. */
export interface JSONPathEvalResult {
  matches: unknown[];
  count: number;
  /** Why the expression could not be evaluated — a parse error is an answer, not a failure. */
  error?: string;
  /** Backend field the expression addresses, when it addresses one rather than selecting a set. */
  filterField?: string;
}

export interface JSONPathEvalRequest {
  jsonpath: string;
  /** Column the path is rooted at, when it addresses a decoded JSON-encoded column. */
  source?: string;
  row: unknown;
}

export interface JSONPathPlaygroundProps {
  open: boolean;
  onClose: () => void;
  /** Sampled rows to browse. "All samples" appears once there is more than one. */
  rows: unknown[];
  /** The expression the field currently holds. */
  value: string;
  /** Commits the drafted expression, along with the column it must be rooted at. */
  onCommit: (path: string, context: { root?: string }) => void;
  /**
   * True when `onCommit` writes the root itself. It only changes what the
   * dialog says about a path that descends into an encoded column: that the
   * root will be recorded, rather than instructing the author to go and record
   * it. Consumers that drop the root leave this unset and keep the warning.
   */
  assignsRoot?: boolean;
  /**
   * The column the field's path is *already* rooted at — its saved `source`.
   *
   * Without it the dialog evaluates from the row while the value it was opened
   * with is written against a decoded column, so a column that works perfectly
   * well reports no matches and an author is invited to fix it.
   */
  source?: string;
  /**
   * Evaluates the draft against the input row, on the backend that will run it.
   * Without it the dialog can pick a path from the object graph but not preview
   * what it selects, and says so instead of guessing.
   */
  evaluate?: (request: JSONPathEvalRequest) => Promise<JSONPathEvalResult>;
  title?: string;
}

const JSONPathPlaygroundContext = createContext<ComponentType<JSONPathPlaygroundProps> | null>(null);

export interface JSONPathPlaygroundProviderProps {
  /**
   * The dialog `JSONPathField` opens from its dropdown footer. Pass
   * `JSONPathPlayground` from `@flanksource/clicky-ui/expressions/playground`:
   * it is Monaco-backed, which is why this entry never imports it. Without a
   * provider the field is a plain input with the tree dropdown and no
   * "Open playground…" action.
   */
  playground: ComponentType<JSONPathPlaygroundProps>;
  children: ReactNode;
}

export function JSONPathPlaygroundProvider({ playground, children }: JSONPathPlaygroundProviderProps) {
  return createElement(JSONPathPlaygroundContext.Provider, { value: playground }, children);
}

/** The playground dialog the nearest provider supplies, or null when the host did not opt in. */
export function useJSONPathPlayground(): ComponentType<JSONPathPlaygroundProps> | null {
  return useContext(JSONPathPlaygroundContext);
}
