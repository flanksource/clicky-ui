import { useCallback, useInsertionEffect, useMemo, useRef, useState } from "react";

export type ReportProgressBase = { version: number; revision: string };

export type ReportProgressOptions<T extends ReportProgressBase> = {
  /** localStorage key prefix; the entry lives under `<storageKey>:<revision>`. */
  storageKey: string;
  /** Identifies the report build; stored and imported progress for another revision is rejected. */
  revision: string;
  /** Format version stored in `progress.version`. Defaults to 1. */
  version?: number;
  /** Empty progress for a revision. */
  create: (revision: string) => T;
  /**
   * Validates the domain content of an already version/revision-checked JSON object and returns the
   * normalized progress. Must throw on anything unexpected.
   */
  validate: (input: Record<string, unknown>) => T;
  /** Download name; defaults to `report-progress-<first 12 chars of revision>.json`. */
  filename?: (revision: string) => string;
};

export type ReportProgress<T extends ReportProgressBase> = {
  progress: T;
  /** Last restore/persist/import problem, empty when there is none. */
  error: string;
  clearError: () => void;
  save: (next: T | ((previous: T) => T)) => void;
  reset: () => void;
  exportJson: () => string;
  /** Triggers a browser download of the exported JSON. */
  download: () => void;
  /** Validates and saves; on failure sets `error` ("Import failed. …"), leaves progress alone and returns false. */
  importJson: (raw: string) => boolean;
  /** Reads a file then imports it; returns false when `confirm` declines or the import fails. */
  importFile: (file: File, options?: { confirm?: () => boolean }) => Promise<boolean>;
};

/** Parses and validates progress JSON; throws a descriptive Error when it does not belong to this report. */
export function parseReportProgress<T extends ReportProgressBase>(
  raw: string,
  options: { revision: string; version: number; validate: (input: Record<string, unknown>) => T },
): T {
  let input: unknown;
  try {
    input = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Progress is not valid JSON: ${String(error)}`);
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Progress must be a JSON object.");
  const record = input as Record<string, unknown>;
  if (record.version !== options.version || record.revision !== options.revision) {
    throw new Error("Progress version or revision does not match this report.");
  }
  return options.validate(record);
}

function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error(`Could not read ${file.name}`));
    reader.readAsText(file);
  });
}

type State<T> = { key: string; progress: T; error: string };

function restore<T extends ReportProgressBase>(options: ReportProgressOptions<T>, key: string): State<T> {
  const empty = options.create(options.revision);
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return { key, progress: empty, error: "" };
    const progress = parseReportProgress(raw, {
      revision: options.revision,
      version: options.version ?? 1,
      validate: options.validate,
    });
    return { key, progress, error: "" };
  } catch (error) {
    return { key, progress: empty, error: `Could not restore progress. ${String(error)}` };
  }
}

/**
 * Revision-keyed report progress in localStorage with validated JSON import and export. Stored
 * progress that is corrupt or belongs to another version/revision is reported through `error` and
 * replaced in memory by `create(revision)`; a failed write keeps the progress in memory and reports it.
 */
export function useReportProgress<T extends ReportProgressBase>(options: ReportProgressOptions<T>): ReportProgress<T> {
  const key = `${options.storageKey}:${options.revision}`;
  const [state, setState] = useState(() => restore(options, key));
  let current = state;
  if (state.key !== key) {
    current = restore(options, key);
    setState(current);
  }
  const { progress, error } = current;
  const { revision, create, validate, filename } = options;
  const version = options.version ?? 1;
  // A new identity per key transition, so callbacks stay stale after switching away and back.
  const generation = useMemo(() => ({ key }), [key]);
  const owner = useRef<{ key: string } | null>(generation);
  const latest = useRef(progress);
  // Insertion effects run before every layout effect, so a child may save from its own layout effect.
  useInsertionEffect(() => {
    owner.current = generation;
    latest.current = progress;
  });
  // Revokes this instance's authority so a pending import cannot write after unmount.
  useInsertionEffect(
    () => () => {
      owner.current = null;
    },
    [],
  );

  const persist = useCallback(
    (next: T) => {
      if (owner.current !== generation) return;
      let message = "";
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch (err) {
        message = `Progress is only in memory. Export before closing. ${String(err)}`;
      }
      latest.current = next;
      setState({ key, progress: next, error: message });
    },
    [generation, key],
  );

  const save = useCallback(
    (next: T | ((previous: T) => T)) => {
      if (owner.current !== generation) return;
      persist(typeof next === "function" ? next(latest.current) : next);
    },
    [generation, persist],
  );

  const importJson = useCallback(
    (raw: string) => {
      if (owner.current !== generation) return false;
      try {
        persist(parseReportProgress(raw, { revision, version, validate }));
        return true;
      } catch (err) {
        setState((previous) => ({ ...previous, error: `Import failed. ${String(err)}` }));
        return false;
      }
    },
    [generation, persist, revision, version, validate],
  );

  return {
    progress,
    error,
    clearError: () => setState((previous) => ({ ...previous, error: "" })),
    save,
    reset: () => persist(create(revision)),
    exportJson: () => JSON.stringify(progress),
    download: () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(progress)], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = filename ? filename(revision) : `report-progress-${revision.slice(0, 12)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    importJson,
    importFile: async (file, importOptions) => {
      let next: T;
      // Validate before asking, so the user is never asked to replace progress with a bad file.
      try {
        next = parseReportProgress(await readFileText(file), { revision, version, validate });
      } catch (err) {
        if (owner.current === generation) setState((previous) => ({ ...previous, error: `Import failed. ${String(err)}` }));
        return false;
      }
      if (owner.current !== generation) return false;
      if (importOptions?.confirm && !importOptions.confirm()) return false;
      if (owner.current !== generation) return false;
      persist(next);
      return true;
    },
  };
}
