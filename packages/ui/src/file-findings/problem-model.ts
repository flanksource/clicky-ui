// A problem (lint violation, schema error, failed check) and where it sits: a
// range in a file, or a value in a JSON document.

import { bySeverity } from "./file-review/marks";
import type { FileFinding, LintSeverity } from "./types";

export type ProblemLocation =
  | {
      kind: "file";
      file: string;
      /** Root `file` is relative to. */
      workDir?: string | undefined;
      /** 1-based; absent for a problem about the whole file. */
      line?: number | undefined;
      column?: number | undefined;
      endLine?: number | undefined;
      endColumn?: number | undefined;
    }
  | {
      kind: "jsonpath";
      /** e.g. `$.records[2].name` */
      jsonPath: string;
      /** Names the JSON document, for problems spanning several. */
      document?: string | undefined;
    };

export type Problem = {
  severity: LintSeverity;
  message: string;
  /** The linter or check that raised it. */
  source: string;
  rule?: string | undefined;
  location?: ProblemLocation | undefined;
};

export function findingProblem(finding: FileFinding): Problem & { finding: FileFinding } {
  const { severity, message, source, rule, file, workDir, line, column, endLine, endColumn } = finding;
  return { severity, message, source, rule, location: { kind: "file", file, workDir, line, column, endLine, endColumn }, finding };
}

function documentName(location: ProblemLocation): string | undefined {
  return location.kind === "file" ? location.file : location.document;
}

function documentKey(location: ProblemLocation): string {
  return JSON.stringify(location.kind === "file" ? ["file", location.workDir ?? "", location.file] : ["jsonpath", location.document ?? ""]);
}

export function spansDocuments(problems: readonly Problem[]): boolean {
  return new Set(problems.flatMap((p) => (p.location ? [documentKey(p.location)] : []))).size > 1;
}

export function locationLabel(location: ProblemLocation, withDocument: boolean): string {
  if (location.kind === "jsonpath")
    return withDocument && location.document ? `${location.document} ${location.jsonPath}` : location.jsonPath;
  const position = [location.line, location.line === undefined ? undefined : location.column].filter(Boolean).join(":");
  return [withDocument ? location.file : "", position].filter(Boolean).join(":");
}

const lineOf = (problem: Problem) => (problem.location?.kind === "file" ? (problem.location.line ?? 0) : 0);
const pathOf = (problem: Problem) => (problem.location?.kind === "jsonpath" ? problem.location.jsonPath : "");
const nameOf = (problem: Problem) => (problem.location ? (documentName(problem.location) ?? "") : "");

/** Worst first, then by document and position in it (`records[2]` before `records[10]`). */
export const compareProblems = (a: Problem, b: Problem) =>
  bySeverity(a, b) ||
  nameOf(a).localeCompare(nameOf(b)) ||
  lineOf(a) - lineOf(b) ||
  pathOf(a).localeCompare(pathOf(b), undefined, { numeric: true });

export type ProblemSection<E> = {
  key: string;
  /** Absent for problems in no named document. */
  document?: { name: string; location: ProblemLocation } | undefined;
  entries: E[];
};

/**
 * The problems in no named document, then one section per file or JSON document
 * in first-appearance order. The loose ones lead so no header appears to own them.
 */
export function documentSections<E>(entries: readonly E[], locate: (entry: E) => ProblemLocation | undefined): ProblemSection<E>[] {
  const named = new Map<string, ProblemSection<E>>();
  const unnamed: ProblemSection<E> = { key: "", entries: [] };
  for (const entry of entries) {
    const location = locate(entry);
    const name = location && documentName(location);
    if (!location || !name) {
      unnamed.entries.push(entry);
      continue;
    }
    const key = documentKey(location);
    const root: ProblemLocation =
      location.kind === "file"
        ? { kind: "file", file: location.file, workDir: location.workDir }
        : { kind: "jsonpath", jsonPath: "$", document: location.document };
    const section = named.get(key) ?? { key, document: { name, location: root }, entries: [] };
    section.entries.push(entry);
    named.set(key, section);
  }
  return [...(unnamed.entries.length ? [unnamed] : []), ...named.values()];
}
