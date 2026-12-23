// Clipboard payloads for the detail header's "Copy details" split button. The
// primary payload is a Markdown brief: a `# name` heading, `- **Label:** value`
// facts, then one fenced `## Title` section per piece of evidence. The generic
// sections here read only common `Test` fields; node adapters contribute the
// domain sections (a command, a CEL assertion, a recording) and extra menu items
// through `TestNodeAdapter.copy`. Pure — no React, no clipboard — so every
// payload is unit-testable as a string.

import type { StaticIconComponent } from "../Icon";
import type { Test } from "./types";
import { formatTestDuration, outcomeFor } from "./status";

/** One `- **label:** value` line under the brief's heading. */
export type BriefFact = { label: string; value: string };

/**
 * One `## title` block of the brief: fenced (tagged with `lang`) by default, or
 * inserted as-is when `markdown` — for lists and links that must stay live.
 * `source` is the file on disk holding the section's full text, which a
 * summarized brief points to when it cuts the section short.
 * A `body` that serializes a step's data is a function, called only when a
 * brief is copied: the sections themselves are rebuilt on render.
 */
export type BriefSection = { title: string; lang?: string; markdown?: boolean; body: string | (() => string); source?: string };

type CopyItemBase = { label: string; icon?: StaticIconComponent | string };

/**
 * A copy menu item: the text it copies (or a loader for text that has to be
 * fetched), or why there is nothing to copy. A `primary` item becomes the
 * button's default action in place of the brief, which moves into the menu as
 * "Copy details"; the first primary item across the adapters wins.
 */
export type CopyItem =
  | (CopyItemBase & { value: string | (() => Promise<string>); primary?: boolean })
  | (CopyItemBase & { reason: string });

/** The copyable item a copy button defaults to, if an adapter marked one `primary`. */
export function primaryCopyItem(items: CopyItem[]): Extract<CopyItem, { value: unknown }> | undefined {
  return items.find((item): item is Extract<CopyItem, { value: unknown }> => "value" in item && item.primary === true);
}

export type CopySections = {
  facts?: BriefFact[];
  brief?: BriefSection[];
  items?: CopyItem[];
  /** The file on disk with the node's full results, which a summarized brief cites for whatever it cut. */
  source?: string;
  /**
   * Other places on disk that hold the node's evidence — a record store's
   * database, a trace store — listed under the brief's facts and in the
   * copied failure details, so a reader can open them.
   */
  references?: BriefFact[];
};

/** Every part of `CopySections` present, except `source`, which only some nodes have. */
export type MergedCopySections = Required<Omit<CopySections, "source">> & Pick<CopySections, "source">;

/** Where a node's evidence lives on disk: its full results file, then the adapters' references. */
export function copyReferences(sections: Pick<MergedCopySections, "source" | "references">): BriefFact[] {
  return [...(sections.source ? [{ label: "Full results", value: sections.source }] : []), ...sections.references];
}

/** How much of each fenced section a summarized brief keeps, and how long a kept line may run. */
export const BRIEF_LIMITS = { lines: 20, lineChars: 300 } as const;

/** Generic sections rendered after every adapter section, so evidence reads before raw output. */
const OUTPUT_TITLES = new Set(["stdout", "stderr", "output"]);

function fact(label: string, value: string | undefined): BriefFact[] {
  return value ? [{ label, value }] : [];
}

function section(title: string, body: string | undefined, lang?: string): BriefSection[] {
  if (!body) return [];
  return [lang ? { title, lang, body } : { title, body }];
}

function nodeLocation(node: Test): string | undefined {
  if (!node.file) return undefined;
  return node.line ? `${node.file}:${node.line}` : node.file;
}

function errorBody(node: Test): string {
  const summary = node.failure_detail?.summary;
  const lines = [node.message, summary !== node.message ? summary : undefined];
  return lines.filter(Boolean).join("\n");
}

function expectationBody(node: Test): string {
  const failure = node.failure_detail;
  if (!failure) return "";
  return [
    failure.matcher && `matcher: ${failure.matcher}`,
    failure.expected && `expected: ${failure.expected}`,
    failure.actual && `actual: ${failure.actual}`,
    failure.location && `at: ${failure.location}`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Sections every node gets, read from the common `Test` fields only. */
export function genericCopySections(node: Test): Required<Omit<CopySections, "source" | "references">> {
  const duration = node.duration ? formatTestDuration(node.duration) : undefined;
  return {
    facts: [
      ...fact("Result", outcomeFor(node) ?? undefined),
      ...fact("Tool", node.framework),
      ...fact("Location", nodeLocation(node)),
      ...fact("Work dir", node.work_dir),
      ...fact("Duration", duration),
    ],
    brief: [
      ...section("Error", errorBody(node)),
      ...section("Expectation", expectationBody(node)),
      ...section("Stack", node.failure_detail?.stack),
      ...(node.log ? section("output", node.log) : [...section("stdout", node.stdout), ...section("stderr", node.stderr)]),
    ],
    items: [],
  };
}

function uniqueBy<T>(values: T[], key: (value: T) => string): T[] {
  const seen = new Set<string>();
  return values.filter((value) => {
    const k = key(value);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Concatenates sections in order, keeping the first fact/section/item per label or title, and the first source. */
export function mergeCopySections(parts: CopySections[]): MergedCopySections {
  const source = parts.find((p) => p.source)?.source;
  return {
    ...(source ? { source } : {}),
    facts: uniqueBy(
      parts.flatMap((p) => p.facts ?? []),
      (f) => f.label,
    ),
    brief: uniqueBy(
      parts.flatMap((p) => p.brief ?? []),
      (s) => s.title,
    ),
    items: uniqueBy(
      parts.flatMap((p) => p.items ?? []),
      (i) => i.label,
    ),
    references: uniqueBy(
      parts.flatMap((p) => p.references ?? []),
      (r) => `${r.label}\u0000${r.value}`,
    ),
  };
}

// A fence one backtick longer than any run in the body, so captured output that
// itself contains ``` cannot close the block early (CommonMark).
function fence(body: string): string {
  const longest = Math.max(0, ...(body.match(/`+/g) ?? []).map((run) => run.length));
  return "`".repeat(Math.max(3, longest + 1));
}

/**
 * Options of a brief. A summarized brief (the default) keeps the first
 * `BRIEF_LIMITS.lines` lines of each fenced section — the last ones of captured
 * output, where a failure shows — and cuts long lines, noting what it dropped
 * and the file on disk that has it. `full` keeps every section whole.
 */
export type BriefOptions = { full?: boolean; source?: string };

function clipLine(line: string): string {
  return line.length > BRIEF_LIMITS.lineChars ? `${line.slice(0, BRIEF_LIMITS.lineChars)}… (${line.length - BRIEF_LIMITS.lineChars} more chars)` : line;
}

/** The kept part of a fenced section's body, and a note naming what was cut and where the rest is. */
function summarize(s: BriefSection, text: string, source: string | undefined): { body: string; note?: string } {
  const all = text.split("\n");
  const keepTail = OUTPUT_TITLES.has(s.title);
  const kept = all.length <= BRIEF_LIMITS.lines ? all : keepTail ? all.slice(-BRIEF_LIMITS.lines) : all.slice(0, BRIEF_LIMITS.lines);
  const clipped = kept.map(clipLine);
  const omitted = all.length - kept.length;
  const shortened = clipped.some((line, i) => line !== kept[i]);
  if (omitted === 0 && !shortened) return { body: text };
  const what = omitted > 0 ? `${omitted} ${keepTail ? "earlier" : "more"} line${omitted === 1 ? "" : "s"} omitted` : "long lines shortened";
  const where = s.source ?? source;
  return { body: clipped.join("\n"), note: `_… ${what}; full text in ${where ? `\`${where}\`` : "Copy full details"}_` };
}

/** The Markdown brief: `# name`, the facts as bullets, then each non-empty section (fenced unless `markdown`). */
export function buildBrief(node: Test, sections: BriefSection[], facts: BriefFact[], options: BriefOptions = {}): string {
  const lines = [`# ${node.name}`];
  if (facts.length > 0) lines.push("", ...facts.map((f) => `- **${f.label}:** ${f.value}`));
  for (const s of sections) {
    const text = typeof s.body === "function" ? s.body() : s.body;
    if (!text) continue;
    lines.push("", `## ${s.title}`, "");
    if (s.markdown) {
      lines.push(text);
      continue;
    }
    const { body, note } = options.full ? { body: text } : summarize(s, text, options.source);
    const marker = fence(body);
    lines.push(`${marker}${s.lang ?? ""}`, body, marker);
    if (note) lines.push(note);
  }
  return lines.join("\n");
}

/**
 * The "Copy details" payload: generic facts and error/expectation sections,
 * then the adapters' sections, then the captured stdout/stderr. Summarized
 * unless `full`; the facts carry where the node and its full results live on disk.
 */
export function buildNodeBrief(node: Test, adapter: CopySections, { full = false }: { full?: boolean } = {}): string {
  const generic = genericCopySections(node);
  const merged = mergeCopySections([
    { facts: generic.facts, brief: generic.brief.filter((s) => !OUTPUT_TITLES.has(s.title)) },
    adapter,
    { brief: generic.brief.filter((s) => OUTPUT_TITLES.has(s.title)) },
  ]);
  return buildBrief(node, merged.brief, [...merged.facts, ...copyReferences(merged)], { full, ...(merged.source ? { source: merged.source } : {}) });
}

/** "Copy as JSON": the node without its children subtree, 2-space indented. */
export function buildNodeJson(node: Test): string {
  const { children: _children, ...rest } = node;
  return JSON.stringify(rest, null, 2);
}
