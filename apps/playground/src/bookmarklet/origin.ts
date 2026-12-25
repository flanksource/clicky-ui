export function bookmarkletParentOrigin(url: string): string {
  const parsed = new URL(url);
  return parsed.protocol === "file:" ? "null" : parsed.origin;
}

/** The panel URL a host frames (on the origin of `playground`), and that origin. `session` is the bridge session shared with the host. */
export function bookmarkletFrame(options: { documentUrl: string; session: string; playground: string }): { src: string; origin: string } {
  const panel = new URL("/", options.playground);
  panel.search = new URLSearchParams({ bookmarklet: "1", parentOrigin: bookmarkletParentOrigin(options.documentUrl), session: options.session }).toString();
  return { src: panel.href, origin: panel.origin };
}

export function matchesBookmarkletParent(options: { expected: string; received: string }): boolean {
  // Chromium with file access serializes file message origins as file://.
  return options.expected === "null" ? options.received === "null" || options.received === "file://" : options.received === options.expected;
}
