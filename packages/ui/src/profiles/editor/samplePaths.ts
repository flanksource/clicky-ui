// Reading field paths out of sampled rows. Nothing here changes a row: unwrap
// rules are applied by the server alone, and the rows the editor holds are
// already what it produced.

type Row = Record<string, unknown>;

const isObject = (value: unknown): value is Row =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export type SamplePathLookup = { found: true; value: unknown } | { found: false };

/**
 * Reads a dotted path out of a sampled row the way the query engine resolves a
 * column's source (commons-db query/row_path.go lookupRowPath): a literal key
 * wins over splitting, at every level. After a key_values unwrap a document holds
 * keys that contain dots themselves (`process.tags` is `{"host.name": …}`), so
 * `process.tags.host.name` is `process` → `tags` → the literal `host.name`.
 * Keep it in step with that function.
 */
export function lookupSamplePath(document: unknown, path: string): SamplePathLookup {
  if (!isObject(document)) return { found: false };
  if (Object.hasOwn(document, path)) return { found: true, value: document[path] };
  for (let dot = path.indexOf("."); dot !== -1; dot = path.indexOf(".", dot + 1)) {
    const head = path.slice(0, dot);
    const nested = Object.hasOwn(document, head) ? document[head] : undefined;
    if (!isObject(nested)) continue;
    const found = lookupSamplePath(nested, path.slice(dot + 1));
    if (found.found) return found;
  }
  return { found: false };
}

function jsType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

/**
 * Every field path the sampled rows carry: nested objects contribute their keys
 * as dotted paths, arrays and scalars are leaves. Each path lists the types it
 * held, since rows disagree (a list in one, JSON text in another).
 */
export function sampleFieldPaths(rows: Row[]): { path: string; types: string[] }[] {
  const types = new Map<string, Set<string>>();
  const visit = (value: Row, prefix: string) => {
    for (const [key, child] of Object.entries(value)) {
      const path = prefix ? `${prefix}.${key}` : key;
      if (isObject(child)) visit(child, path);
      else types.set(path, (types.get(path) ?? new Set()).add(jsType(child)));
    }
  };
  for (const row of rows) visit(row, "");
  return [...types]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([path, held]) => ({ path, types: [...held].sort() }));
}
