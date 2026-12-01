const SOURCE_READ_BATCH_SIZE = 8;

export function forEachSourceInOrder<T, R>(options: {
  sources: readonly T[];
  read: (source: T) => Promise<R>;
  apply: (result: R) => void;
}): Promise<void> {
  async function readBatch(offset: number): Promise<void> {
    if (offset >= options.sources.length) return;
    const batch = options.sources.slice(offset, offset + SOURCE_READ_BATCH_SIZE);
    const results = await Promise.all(batch.map(async source => options.read(source)));
    results.forEach(options.apply);
    return readBatch(offset + SOURCE_READ_BATCH_SIZE);
  }

  return readBatch(0);
}
