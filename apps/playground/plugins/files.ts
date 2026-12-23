import { randomUUID } from "node:crypto";
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { describeError } from "./http";

/** Replaces `path` in one rename, so a reader or a crash never sees half a file. */
export function writeFileAtomic(path: string, data: string | Uint8Array, { mode }: { mode?: number } = {}): void {
  const directory = dirname(path);
  mkdirSync(directory, { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, data, { flag: "wx", flush: true, ...(mode === undefined ? {} : { mode }) });
    renameSync(temporary, path);
  } finally {
    rmSync(temporary, { force: true });
  }
  const handle = openSync(directory, "r");
  try {
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
}

export type JsonStoreShape<T> = {
  /** What a store that was never written holds. */
  empty: () => T;
  /** Returns the value as `T`, or throws naming `file`. */
  parse: (value: unknown, file: string) => T;
};

/** A JSON file the playground owns, validated on every read. */
export function readJsonStore<T>(file: string, { empty, parse }: JsonStoreShape<T>): T {
  if (!existsSync(file)) return empty();
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(`${file} is not valid JSON — fix or delete it (${describeError(error)})`);
  }
  return parse(value, file);
}

export function writeJsonStore(file: string, value: unknown, options: { mode?: number } = {}): void {
  writeFileAtomic(file, `${JSON.stringify(value, null, 2)}\n`, options);
}
