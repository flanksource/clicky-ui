import { describe, expect, it } from "vitest";
import { shellCommandLine, shellCommandLines, shellQuote, splitShellWords } from "./shell-command";

describe("splitShellWords", () => {
  it.each([
    ["git status", ["git", "status"]],
    ["  git   status  ", ["git", "status"]],
    ["printf '%s|%s' 'east coast' 'it'\\''s 0'", ["printf", "'%s|%s'", "'east coast'", "'it'\\''s 0'"]],
    ['echo "a b" c\\ d', ["echo", '"a b"', "c\\ d"]],
    ["", []],
  ])("splits %j into words, keeping each word's quoting", (line, words) => {
    expect(splitShellWords(line)).toEqual(words);
  });
});

describe("shellCommandLines", () => {
  it("puts each flag with its value on its own indented continuation line", () => {
    expect(
      shellCommandLines(
        "cd /repo && oipa-cli --context prod-bots --no-progress osc run --prepare '/a b/xml' --manifest /m.json --ndjson",
      ),
    ).toBe(
      [
        "cd /repo && oipa-cli \\",
        "  --context prod-bots \\",
        "  --no-progress osc run \\",
        "  --prepare '/a b/xml' \\",
        "  --manifest /m.json \\",
        "  --ndjson",
      ].join("\n"),
    );
  });

  it("keeps a command without flags on one line", () => {
    expect(shellCommandLines("git status")).toBe("git status");
  });

  it("leaves newline-separated commands unchanged instead of merging them", () => {
    const script = "make build\nmake test --verbose";
    expect(shellCommandLines(script)).toBe(script);
  });

  it("leaves a command with a comment unchanged so comment words stay in the comment", () => {
    const line = "make build # then run --verbose";
    expect(shellCommandLines(line)).toBe(line);
  });

  it("still splits flags when a # appears inside a word or quotes", () => {
    expect(shellCommandLines("tool --tag a#b --note '# x'")).toBe("tool \\\n  --tag a#b \\\n  --note '# x'");
  });
});

describe("shellQuote", () => {
  it.each([
    ["oipa-cli", "oipa-cli"],
    ["--batch-size=500", "--batch-size=500"],
    ["/usr/local/bin/openscad", "/usr/local/bin/openscad"],
    ["", "''"],
    ["cycle one", "'cycle one'"],
    ["nightly's run", "'nightly'\"'\"'s run'"],
    ["/models/box output.stl", "'/models/box output.stl'"],
  ])("quotes %j as %s", (value, expected) => {
    expect(shellQuote(value)).toBe(expected);
  });
});

describe("shellCommandLine", () => {
  it("joins the command and each argument through shellQuote", () => {
    expect(shellCommandLine({ command: "git", args: ["commit", "-m", "fix bug"] })).toBe(
      "git commit -m 'fix bug'",
    );
  });

  it("quotes an empty argument rather than dropping it", () => {
    expect(shellCommandLine({ command: "printf", args: [""] })).toBe("printf ''");
  });

  it("prefixes a cd when cwd is a non-empty string", () => {
    expect(shellCommandLine({ command: "git", args: ["status"], cwd: "/repo path" })).toBe(
      "cd '/repo path' && git status",
    );
  });

  it("omits the cd prefix when cwd is undefined", () => {
    expect(shellCommandLine({ command: "git", args: ["status"] })).toBe("git status");
  });

  it("omits the cd prefix when cwd is an empty string", () => {
    expect(shellCommandLine({ command: "git", args: ["status"], cwd: "" })).toBe("git status");
  });

  it("quotes a command path containing a space", () => {
    expect(shellCommandLine({ command: "/opt/my tool/run", args: [] })).toBe("'/opt/my tool/run'");
  });
});
