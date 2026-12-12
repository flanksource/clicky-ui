const UNITS = ["B", "KB", "MB", "GB"] as const;

/** Binary file size, one decimal above bytes: `512 B`, `1.5 KB`, `5.0 MB`. */
export function formatFileSize(bytes: number): string {
  let size = bytes;
  let unit = 0;
  while (size >= 1024 && unit < UNITS.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return unit === 0 ? `${size} B` : `${size.toFixed(1)} ${UNITS[unit]}`;
}

function matchesAcceptToken(file: File, token: string): boolean {
  const lower = token.trim().toLowerCase();
  if (lower.startsWith(".")) return file.name.toLowerCase().endsWith(lower);
  if (lower.endsWith("/*")) return file.type.toLowerCase().startsWith(lower.slice(0, -1));
  return file.type.toLowerCase() === lower;
}

/**
 * The reason a file cannot be uploaded, or null when it can. `accept` uses the `<input accept>`
 * syntax: comma-separated `.ext`, `type/sub` and `type/*` tokens.
 */
export function validateFile(file: File, constraints: { accept?: string; maxSize?: number }): string | null {
  if (file.size === 0) return `${file.name} is empty`;
  const tokens = constraints.accept?.split(",").map((token) => token.trim()).filter(Boolean) ?? [];
  if (tokens.length > 0 && !tokens.some((token) => matchesAcceptToken(file, token))) {
    return `${file.name} is not an accepted file type (${tokens.join(", ")})`;
  }
  if (constraints.maxSize !== undefined && file.size > constraints.maxSize) {
    return `${file.name} is ${formatFileSize(file.size)}, over the ${formatFileSize(constraints.maxSize)} limit`;
  }
  return null;
}
