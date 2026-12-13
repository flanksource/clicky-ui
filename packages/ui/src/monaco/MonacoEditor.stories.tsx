import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, type ReactNode } from "react";
import { Button } from "../components/button";
import { Modal } from "../overlay/Modal";
import { MonacoEditor, type Monaco } from "./MonacoEditor";
import { MonacoProvider } from "./MonacoProvider";
import type { MonacoCompletionSource } from "./completion-registry";

// The editor worker is enough here: no language services are used.
function getEditorWorker(): Worker {
  return new Worker(new URL("monaco-editor/esm/vs/editor/editor.worker.js", import.meta.url), { type: "module" });
}

const FORMULA = "story-formula";

/** Registers a tiny language so the completion stories have something to complete. */
function registerFormula(monaco: Monaco) {
  if (monaco.languages.getLanguages().some((language) => language.id === FORMULA)) return;
  monaco.languages.register({ id: FORMULA });
  monaco.languages.setMonarchTokensProvider(FORMULA, {
    tokenizer: { root: [[/[A-Z_]+(?=\()/, "keyword"], [/\d+/, "number"], [/"[^"]*"/, "string"]] },
  });
  monaco.editor.defineTheme("story-contrast", {
    base: "vs-dark",
    inherit: true,
    rules: [{ token: "keyword", foreground: "ffb454", fontStyle: "bold" }],
    colors: { "editor.background": "#10141c" },
  });
}

function wordsAt(monaco: Monaco, words: string[]): MonacoCompletionSource {
  return ({ model, position }) => {
    const word = model.getWordUntilPosition(position);
    const range = { startLineNumber: position.lineNumber, endLineNumber: position.lineNumber, startColumn: word.startColumn, endColumn: word.endColumn };
    return { suggestions: words.map((label) => ({ label, kind: monaco.languages.CompletionItemKind.Function, insertText: label, range })) };
  };
}

function Providers({ children }: { children: ReactNode }) {
  return <MonacoProvider getWorker={getEditorWorker}>{children}</MonacoProvider>;
}

function ThemeExample({ theme }: { theme: string | undefined }) {
  const [value, setValue] = useState('SUM(1, 2)\nROUND("1.5")');
  return (
    <Providers>
      <MonacoEditor value={value} onChange={setValue} language={FORMULA} path="inmemory://story/theme.formula" height="8rem" beforeMount={registerFormula} {...(theme ? { theme } : {})} />
    </Providers>
  );
}

function AutoHeightExample({ minLines, maxLines }: { minLines: number; maxLines: number }) {
  const [value, setValue] = useState("one line");
  return (
    <Providers>
      <MonacoEditor
        value={value}
        onChange={setValue}
        language="plaintext"
        path="inmemory://story/auto-height.txt"
        minLines={minLines}
        maxLines={maxLines}
        options={{ lineNumbers: "off", glyphMargin: false, folding: false, padding: { top: 8, bottom: 8 } }}
      />
    </Providers>
  );
}

function SharedCompletionsExample() {
  const [left, setLeft] = useState("");
  const [right, setRight] = useState("");
  const [sources, setSources] = useState<{ left: MonacoCompletionSource; right: MonacoCompletionSource } | null>(null);
  return (
    <Providers>
      <div className="space-y-density-2">
        <p className="text-xs text-muted-foreground">Both editors share the {FORMULA} language. Type a letter and press Ctrl+Space: each offers only its own items, once.</p>
        <MonacoEditor
          value={left}
          onChange={setLeft}
          language={FORMULA}
          path="inmemory://story/left.formula"
          height="5rem"
          beforeMount={(monaco) => {
            registerFormula(monaco);
            setSources({ left: wordsAt(monaco, ["SUM", "SUBTRACT"]), right: wordsAt(monaco, ["ROUND", "RANDOM"]) });
          }}
          {...(sources ? { completions: sources.left } : {})}
        />
        <MonacoEditor
          value={right}
          onChange={setRight}
          language={FORMULA}
          path="inmemory://story/right.formula"
          height="5rem"
          {...(sources ? { completions: sources.right } : {})}
        />
      </div>
    </Providers>
  );
}

function FloatingSuggestionsExample() {
  const [open, setOpen] = useState(true);
  const [value, setValue] = useState("");
  const [source, setSource] = useState<MonacoCompletionSource | null>(null);
  return (
    <Providers>
      <Button onClick={() => setOpen(true)}>Open formula editor</Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit formula" size="md">
        <p className="mb-2 text-xs text-muted-foreground">
          The editor is three lines tall inside a clipped dialog. Type a letter: suggestions render in the floating layer above the modal instead of being cut off.
        </p>
        <MonacoEditor
          value={value}
          onChange={setValue}
          language={FORMULA}
          path="inmemory://story/floating.formula"
          minLines={2}
          maxLines={3}
          overflowWidgets="floating"
          beforeMount={(monaco) => {
            registerFormula(monaco);
            setSource(() => wordsAt(monaco, ["SUM", "SUBTRACT", "ROUND", "RANDOM", "REVENUE", "RATIO", "RANK"]));
          }}
          {...(source ? { completions: source } : {})}
          options={{ lineNumbers: "off", folding: false, glyphMargin: false, padding: { top: 6, bottom: 6 } }}
        />
      </Modal>
    </Providers>
  );
}

const meta = {
  title: "Monaco/MonacoEditor",
  component: MonacoEditor,
  tags: ["autodocs", "browser"],
  parameters: {
    docs: {
      description: {
        component:
          "Monaco in a sized frame. `theme`, `options`, `minLines`/`maxLines`, `overflowWidgets=\"floating\"` and `completions` cover what hosts otherwise rebuild around `@monaco-editor/react`: a global theme that does not get reset by the next editor, auto-height, suggestions that escape a modal, and one completion provider per language dispatching by model.",
      },
    },
  },
} satisfies Meta<typeof MonacoEditor>;

export default meta;
type Story = StoryObj<typeof meta>;

const noArgs = { value: "", language: "plaintext", path: "inmemory://story/unused" } as const;

/** Without `theme`, the editor follows the clicky-ui ThemeProvider; toggle the toolbar theme to see it. */
export const FollowsThemeProvider: Story = { args: noArgs, render: () => <ThemeExample theme={undefined} /> };

/** A host-defined theme applies page-wide and is not reset by editors that ask for none. */
export const ExplicitTheme: Story = { args: noArgs, render: () => <ThemeExample theme="story-contrast" /> };

/** Grows with its content from 2 to 6 lines, then scrolls. */
export const AutoHeight: Story = { args: noArgs, render: () => <AutoHeightExample minLines={2} maxLines={6} /> };

/** Two editors, one language, separate completion sources. */
export const SharedCompletionRegistry: Story = { args: noArgs, render: () => <SharedCompletionsExample /> };

/** Suggestions stay above an open modal and are not clipped by it. */
export const FloatingSuggestionsInModal: Story = { args: noArgs, render: () => <FloatingSuggestionsExample /> };
