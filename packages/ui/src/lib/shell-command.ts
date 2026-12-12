// Renders a command + argv (+ optional cwd) as a line pasteable into a POSIX shell.

export function shellQuote(value: string): string {
  if (/^[A-Za-z0-9_@%+=:,./-]+$/.test(value)) return value;
  return `'${value.replaceAll("'", `'"'"'`)}'`;
}

export function shellCommandLine({
  command,
  args,
  cwd,
}: {
  command: string;
  args?: string[];
  cwd?: string;
}): string {
  const line = [command, ...(args ?? [])].map(shellQuote).join(" ");
  return cwd ? `cd ${shellQuote(cwd)} && ${line}` : line;
}

/** The words of a shell line, each kept exactly as written (quotes and escapes included). */
export function splitShellWords(line: string): string[] {
  const words: string[] = [];
  let word = "";
  let quote: "'" | '"' | undefined;
  for (let i = 0; i < line.length; i++) {
    const char = line[i]!;
    if (quote) {
      word += char;
      if (char === "\\" && quote === '"' && i + 1 < line.length) word += line[++i];
      else if (char === quote) quote = undefined;
    } else if (char === "'" || char === '"') {
      quote = char;
      word += char;
    } else if (char === "\\" && i + 1 < line.length) {
      word += char + line[++i];
    } else if (/\s/.test(char)) {
      if (word) words.push(word);
      word = "";
    } else {
      word += char;
    }
  }
  if (word) words.push(word);
  return words;
}

/**
 * A shell line laid out to read: the command, then each `--flag` and the words
 * up to the next flag on their own indented continuation line. Pastes into a
 * shell as the same command. Input that is already multi-line, or that holds a
 * comment, is returned unchanged: re-flowing it would merge separate commands
 * or move words into the comment.
 */
export function shellCommandLines(line: string): string {
  if (line.includes("\n")) return line;
  const words = splitShellWords(line);
  if (words.some((word) => word.startsWith("#"))) return line;
  const lines: string[][] = [[]];
  for (const word of words) {
    if (word.startsWith("-") && lines[lines.length - 1]!.length > 0) lines.push([]);
    lines[lines.length - 1]!.push(word);
  }
  return lines.map((words, i) => (i === 0 ? "" : "  ") + words.join(" ")).join(" \\\n");
}
