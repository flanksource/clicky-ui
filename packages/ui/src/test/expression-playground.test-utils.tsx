// Stand-ins for Monaco, so the real ExpressionPlayground renders in jsdom.
//
// The real editor cannot run here (it injects stylesheets and spawns workers),
// so a test replaces two modules from its own file, where `vi.mock` is hoisted:
//
//   vi.mock("monaco-editor", async () => (await import("../test/expression-playground.test-utils")).monacoEditorStub);
//   vi.mock("../monaco/MonacoEditor", async () => (await import("../test/expression-playground.test-utils")).fakeMonacoEditorModule);
//
// Each editor becomes a textarea named by its model path, which is what the
// playground names its two panes by, and it hands the playground an editor
// whose caret edits append at the end and whose whole-document edits replace
// the text; every edit is recorded in `insertedExpressions`.

import { useEffect, useRef } from "react";
import { vi } from "vitest";
import type { MonacoEditorProps } from "../monaco/types";

export const monacoEditorStub = {
  editor: { setTheme: vi.fn(), getModels: () => [], setModelMarkers: vi.fn(), tokenize: () => [] },
  MarkerSeverity: { Error: 8 },
};

/** Every expression the object graph wrote into the source editor, in order. */
export const insertedExpressions: string[] = [];

/** The source pane's model path, the accessible name of its textarea. */
export const SOURCE_PANE = "inmemory://expressions/source";

/** The input pane's model path, the accessible name of its textarea. */
export const INPUT_PANE = "inmemory://expressions/input.yaml";

// The two ranges an insertion can name: the caret, which the fake keeps at the
// end of the text, and the whole document.
const CARET_AT_END = { caret: true };
const WHOLE_DOCUMENT = { wholeDocument: true };

const monacoNamespace ={ KeyMod: { CtrlCmd: 2048 }, KeyCode: { Enter: 3 } };

function FakeMonacoEditor({ value, onChange, path, language, onMount }: MonacoEditorProps) {
  const latest = useRef(value);
  latest.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    onMount?.(
      {
        addAction: () => ({ dispose: () => undefined }),
        getModel: () => ({ uri: { toString: () => path ?? "" }, getFullModelRange: () => WHOLE_DOCUMENT }),
        getSelection: () => CARET_AT_END,
        executeEdits: (_source: string, edits: Array<{ range: unknown; text: string }>) => {
          const text = edits[0]?.text ?? "";
          insertedExpressions.push(text);
          onChangeRef.current?.(edits[0]?.range === WHOLE_DOCUMENT ? text : latest.current + text);
        },
        focus: () => undefined,
      } as never,
      monacoNamespace as never,
    );
  }, [onMount, path]);

  return (
    <textarea
      aria-label={path}
      data-language={language}
      value={value}
      onChange={(event) => onChange?.(event.target.value)}
    />
  );
}

export const fakeMonacoEditorModule = { MonacoEditor: FakeMonacoEditor };
