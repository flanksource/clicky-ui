// @vitest-environment node
import { expect, it, vi } from "vitest";
import { forEachSourceInOrder } from "./source-io";

it("bounds concurrent reads and applies results in source order", async () => {
  const sources = Array.from({ length: 9 }, (_, index) => `source-${index}.tsx`);
  const pending = new Map<string, (source: string) => void>();
  const read = vi.fn((source: string) => {
    if (source === sources.at(-1)) return Promise.resolve(source);
    return new Promise<string>(resolve => { pending.set(source, resolve); });
  });
  const apply = vi.fn<(name: string) => void>();
  const done = forEachSourceInOrder({ sources, read, apply });

  expect(read).toHaveBeenCalledTimes(8);
  for (const [source, resolve] of [...pending].reverse()) resolve(source);
  await done;

  expect(apply.mock.calls.map(([name]) => name)).toEqual(sources);
});

it("propagates read failures without applying the failed batch or starting the next one", async () => {
  const missing = "missing.tsx";
  const sources = [missing, ...Array.from({ length: 8 }, (_, index) => `source-${index}.tsx`)];
  const failure = new Error(`Unable to read ${missing}`);
  const read = vi.fn(async (source: string) => {
    if (source === missing) throw failure;
    return source;
  });
  const apply = vi.fn();

  await expect(forEachSourceInOrder({ sources, read, apply })).rejects.toBe(failure);
  expect(read).toHaveBeenCalledTimes(8);
  expect(apply).not.toHaveBeenCalled();
});
