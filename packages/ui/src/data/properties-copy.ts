import { UiCopy } from "../icons";
import type { PropertiesAction } from "./Properties";

/** The text a property copies as: a string verbatim, anything structured as indented JSON. */
export function propertyCopyText(value: unknown): string {
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2) ?? String(value);
}

/**
 * The copy button for a Properties row, shared so every properties list copies
 * the same text. A failed or unavailable clipboard surfaces as an error rather
 * than a button that silently does nothing.
 */
export function copyPropertyAction<V = unknown>(
  overrides: Partial<Pick<PropertiesAction<V>, "label" | "visible">> = {},
): PropertiesAction<V> {
  return {
    id: "copy",
    icon: UiCopy,
    label: (key) => `Copy ${key}`,
    ...overrides,
    onClick: (_key, value) => {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard is unavailable");
      void navigator.clipboard.writeText(propertyCopyText(value));
    },
  };
}
