/** Serializes JSON for an HTML script element, where a literal less-than sign can end the script data. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}
