export type MarkdownMetadata =
  | { kind: "badge" | "status" | "icon"; tone?: string | undefined; symbol?: string; text?: string }
  | { kind: "progress" }
  | { kind: "segment"; count: number }
  | { kind: "callout"; tone: string }
  | { kind: "code"; fence: string; language: string };

export function markdownAttributes(metadata: MarkdownMetadata) {
  return Object.fromEntries(
    Object.entries(metadata)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => ["data-markdown-" + key, String(value)]),
  ) as Record<`data-markdown-${string}`, string>;
}
