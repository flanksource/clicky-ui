import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => {
  const model = { getLineCount: () => 50, getLineMaxColumn: () => 80 };
  const state = {
    value: "",
    path: "",
    readOnly: undefined as boolean | undefined,
    onChange: undefined as ((value: string) => void) | undefined,
    decorations: [] as Array<{ range: unknown; options: Record<string, unknown> }>,
    onMouseDown: undefined as ((event: { target: { type?: number; position?: { lineNumber: number } } }) => void) | undefined,
    mouseHandlers: [] as Array<NonNullable<typeof state.onMouseDown>>,
    actions: [] as Array<{ id: string; run: () => void }>,
    selection: { startLineNumber: 3, endLineNumber: 5, endColumn: 4 },
    zones: new Map<string, { afterLineNumber: number; heightInPx?: number; domNode: HTMLElement }>(),
  };
  let zoneId = 0;
  const editor = {
    getValue: () => state.value,
    setValue: vi.fn(),
    getModel: () => model,
    getDomNode: () => document.createElement("div"),
    updateOptions: vi.fn(),
    createDecorationsCollection: vi.fn((decorations: typeof state.decorations) => {
      state.decorations = decorations;
      return { clear: vi.fn() };
    }),
    onMouseDown: vi.fn((callback: NonNullable<typeof state.onMouseDown>) => {
      state.onMouseDown = callback;
      state.mouseHandlers.push(callback);
      return { dispose: vi.fn() };
    }),
    addAction: vi.fn((action: { id: string; run: () => void }) => {
      state.actions.push(action);
      return { dispose: vi.fn() };
    }),
    getSelection: () => state.selection,
    onDidScrollChange: vi.fn(() => ({ dispose: vi.fn() })),
    revealLineInCenter: vi.fn(),
    setPosition: vi.fn(),
    focus: vi.fn(),
    getTopForLineNumber: (line: number) => line * 20,
    getScrollTop: () => 0,
    changeViewZones: vi.fn((callback: (accessor: {
      addZone: (zone: { afterLineNumber: number; heightInPx?: number; domNode: HTMLElement }) => string;
      removeZone: (id: string) => void;
    }) => void) =>
      callback({
        addZone: (zone) => {
          const id = `zone-${++zoneId}`;
          state.zones.set(id, zone);
          return id;
        },
        removeZone: (id) => void state.zones.delete(id),
      }),
    ),
  };
  const registered: string[] = [];
  const monaco = {
    editor: { setModelMarkers: vi.fn(), ScrollType: { Smooth: 0, Immediate: 1 } },
    MarkerSeverity: { Error: 8, Warning: 4, Info: 2 },
    languages: {
      getLanguages: vi.fn(() => registered.map((id) => ({ id }))),
      register: vi.fn((language: { id: string }) => void registered.push(language.id)),
      setMonarchTokensProvider: vi.fn(),
      setLanguageConfiguration: vi.fn(),
    },
  };
  return { model, state, editor, monaco, registered, languages: [] as string[] };
});

vi.mock("monaco-editor", async () => (await import("../test/monaco-core.test-utils")).monacoCoreStub);
vi.mock("@monaco-editor/react", () => ({
  loader: { config: () => undefined },
  default: function FakeMonacoEditor({
    value,
    language,
    path,
    options,
    onChange,
    beforeMount,
    onMount,
  }: {
    value: string;
    language: string;
    path: string;
    options: { readOnly: boolean };
    onChange: (value: string | undefined) => void;
    beforeMount?: (monaco: typeof fake.monaco) => void;
    onMount?: (editor: typeof fake.editor, monaco: typeof fake.monaco) => void;
  }) {
    fake.state.value = value;
    fake.state.path = path;
    fake.state.readOnly = options.readOnly;
    fake.state.onChange = onChange;
    // @monaco-editor/react runs beforeMount ahead of creating the model, so the
    // language an editor opens with has to be registered by then.
    const [created] = useState(() => {
      beforeMount?.(fake.monaco);
      fake.languages.push(language);
      return true;
    });
    void created;
    useEffect(() => {
      onMount?.(fake.editor, fake.monaco);
    }, []);
    return null;
  },
}));

import { MonacoProvider } from "../monaco/MonacoProvider";
import { AnnotatedCode } from "./AnnotatedCode";
import type { FileFinding } from "./types";

const FINDINGS: FileFinding[] = [
  {
    file: "pkg/a.go",
    line: 12,
    column: 3,
    severity: "warning",
    message: "Unused parameter",
    source: "golangci-lint",
    rule: "unparam",
    kind: "lint",
  },
  {
    file: "pkg/a.go",
    line: 30,
    column: 2,
    endLine: 34,
    endColumn: 5,
    severity: "error",
    message: "Test failed",
    source: "go test",
    rule: "TestA",
    kind: "test",
  },
];

function mount(props: Partial<React.ComponentProps<typeof AnnotatedCode>> = {}) {
  return render(
    <MonacoProvider getWorker={() => ({}) as Worker}>
      <AnnotatedCode path="pkg/a.go" workDir="/repo" source={"package a\n"} findings={FINDINGS} {...props} />
    </MonacoProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  fake.state.onMouseDown = undefined;
  fake.state.mouseHandlers.length = 0;
  fake.state.actions.length = 0;
  fake.state.zones.clear();
  fake.state.selection = { startLineNumber: 3, endLineNumber: 5, endColumn: 4 };
  fake.languages.length = 0;
  fake.registered.length = 0;
});

describe("AnnotatedCode", () => {
  it.each([
    { path: "/repo/guide #1.md", workDir: undefined, expected: "file:///repo/guide%20%231.md" },
    { path: "/repo/guide.md", workDir: "/other", expected: "file:///repo/guide.md" },
    { path: "docs/guide.md", workDir: "/repo", expected: "file:///repo/docs/guide.md" },
  ])("opens a valid editor URI for $path", async ({ expected, ...props }) => {
    mount(props);
    await waitFor(() => expect(fake.state.path).toBe(expected));
  });
  it.each([
    ["web/src/App.tsx", "findings-typescript"],
    ["config/data.json", "findings-json"],
    ["pkg/a.go", "go"],
  ])("opens %s as %s, registered before the editor creates its model", async (path, language) => {
    mount({ path });

    await waitFor(() => expect(fake.languages).toEqual([language]));
    expect(fake.registered.includes(language)).toBe(language.startsWith("findings-"));
  });

  it("marks each finding's range, using the rest of the line when it has no end", async () => {
    mount();

    await waitFor(() => {
      expect(fake.monaco.editor.setModelMarkers).toHaveBeenCalledWith(fake.model, "findings", [
        {
          severity: 4,
          message: "Unused parameter",
          source: "golangci-lint",
          code: "unparam",
          startLineNumber: 12,
          startColumn: 3,
          endLineNumber: 12,
          endColumn: 80,
        },
        {
          severity: 8,
          message: "Test failed",
          source: "go test",
          code: "TestA",
          startLineNumber: 30,
          startColumn: 2,
          endLineNumber: 34,
          endColumn: 5,
        },
      ]);
    });
  });

  it("decorates the gutter and covered lines, with the message on hover", async () => {
    mount();

    await waitFor(() => expect(fake.state.decorations).toHaveLength(2));

    expect(fake.editor.updateOptions).toHaveBeenCalledWith({ glyphMargin: true });
    expect(fake.state.decorations[1]).toEqual({
      range: { startLineNumber: 30, startColumn: 1, endLineNumber: 34, endColumn: 1 },
      options: {
        isWholeLine: true,
        className: "bg-red-500 opacity-10",
        glyphMarginClassName: expect.stringContaining("bg-red-500"),
        glyphMarginHoverMessage: { value: "Test failed" },
      },
    });
  });

  it("lists the findings in a read-only rail", async () => {
    mount();

    const rail = await screen.findByTestId("comment-all-rail");

    expect(within(rail).getByText(/Unused parameter/)).toBeInTheDocument();
    expect(within(rail).getByText(/Test failed/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("only reserves a findings rail while findings exist, including after they arrive or clear", async () => {
    function ChangingFindings() {
      const [findings, setFindings] = useState<readonly FileFinding[]>([]);
      return (
        <MonacoProvider getWorker={() => ({}) as Worker}>
          <button type="button" onClick={() => setFindings(FINDINGS)}>Load findings</button>
          <button type="button" onClick={() => setFindings([])}>Clear findings</button>
          <AnnotatedCode path="pkg/a.go" source={"package a\n"} findings={findings} />
        </MonacoProvider>
      );
    }
    const { container } = render(<ChangingFindings />);
    const paneCount = () => container.querySelector("[data-annotated-code]")!.children.length;
    expect({ panes: paneCount(), rail: screen.queryByTestId("comment-all-rail") }).toEqual({ panes: 1, rail: null });

    fireEvent.click(screen.getByRole("button", { name: "Load findings" }));
    const rail = await screen.findByTestId("comment-all-rail");
    expect({ panes: paneCount(), finding: within(rail).getByText(/Unused parameter/).textContent }).toEqual({ panes: 2, finding: expect.stringContaining(FINDINGS[0]!.message) });

    fireEvent.click(screen.getByRole("button", { name: "Clear findings" }));
    expect({ panes: paneCount(), rail: screen.queryByTestId("comment-all-rail") }).toEqual({ panes: 1, rail: null });
  });

  it("focuses the thread of a finding when a line inside its range is clicked", async () => {
    const onLineChange = vi.fn();
    mount({ onLineChange });
    await waitFor(() => expect(fake.state.onMouseDown).toBeDefined());

    fake.state.onMouseDown!({ target: { position: { lineNumber: 33 } } });

    const focused = await screen.findByTestId("comment-focused-rail");
    expect(within(focused).getByText(/Test failed/)).toBeInTheDocument();
    expect(within(focused).getByText("Attached to line 30")).toBeInTheDocument();
    expect(onLineChange).toHaveBeenCalledWith(30);
  });

  it("ignores a click on a line no finding covers", async () => {
    const onLineChange = vi.fn();
    mount({ onLineChange });
    await waitFor(() => expect(fake.state.onMouseDown).toBeDefined());

    fake.state.onMouseDown!({ target: { position: { lineNumber: 20 } } });

    expect(screen.queryByTestId("comment-focused-rail")).toBeNull();
    expect(onLineChange).not.toHaveBeenCalled();
  });

  it("reveals the requested line and focuses the finding that starts there", async () => {
    mount({ line: 12 });

    await waitFor(() => expect(fake.editor.revealLineInCenter).toHaveBeenCalledWith(12));
    const focused = await screen.findByTestId("comment-focused-rail");
    expect(within(focused).getByText(/Unused parameter/)).toBeInTheDocument();
  });

  it("places and focuses the cursor at the requested column of the requested line", async () => {
    const position = { lineNumber: 20, column: 7 };
    mount({ line: position.lineNumber, column: position.column });

    await waitFor(() => expect(fake.editor.setPosition).toHaveBeenCalledWith(position));
    expect(fake.editor.focus).toHaveBeenCalled();
  });

  it("leaves the cursor alone when only a line is requested", async () => {
    mount({ line: 20 });

    await waitFor(() => expect(fake.editor.revealLineInCenter).toHaveBeenCalledWith(20));
    expect(fake.editor.setPosition).not.toHaveBeenCalled();
  });

  it("reveals a line with no finding without opening a thread", async () => {
    mount({ line: 20 });

    await waitFor(() => expect(fake.editor.revealLineInCenter).toHaveBeenCalledWith(20));
    expect(screen.queryByTestId("comment-focused-rail")).toBeNull();
  });

  it("scrolls the editor to a thread's line when its card is clicked in the rail", async () => {
    mount();
    const cards = await screen.findAllByTestId("comment-feed-item");

    fireEvent.click(cards[1]!);

    expect(fake.editor.revealLineInCenter).toHaveBeenCalledWith(30, 0);
  });

  it("is read-only without onChange", async () => {
    mount();

    await waitFor(() => expect(fake.state.readOnly).toBe(true));
  });

  it("is editable with onChange, which receives each edit while the markers stay", async () => {
    const onChange = vi.fn();
    mount({ onChange });
    await waitFor(() => expect(fake.monaco.editor.setModelMarkers).toHaveBeenCalled());
    const markerCalls = fake.monaco.editor.setModelMarkers.mock.calls.length;
    const edited = "package a\n\nfunc b() {}\n";

    fake.state.onChange!(edited);

    expect(fake.state.readOnly).toBe(false);
    expect(onChange).toHaveBeenCalledWith(edited);
    expect(fake.monaco.editor.setModelMarkers).toHaveBeenCalledTimes(markerCalls);
  });

  it("lists no findings under their lines unless asked", async () => {
    mount();

    await waitFor(() => expect(fake.state.decorations).toHaveLength(2));
    expect(fake.state.zones.size).toBe(0);
  });

  it("lists each finding under its line, worst first, as the review source view does", async () => {
    const schemaError: FileFinding = {
      file: "pkg/a.go",
      line: 12,
      severity: "error",
      path: "/conditions/dueDate",
      message: "/conditions/dueDate: missing property 'fieldRef'",
      source: "json",
      rule: "schema",
      kind: "lint",
    };
    const onLineChange = vi.fn();
    mount({ inlineFindings: true, findings: [...FINDINGS, schemaError], onLineChange });

    await waitFor(() => expect(fake.state.zones.size).toBe(2));
    const zones = [...fake.state.zones.values()].sort((a, b) => a.afterLineNumber - b.afterLineNumber);
    expect(zones.map((zone) => [zone.afterLineNumber, zone.heightInPx])).toEqual([[12, 40], [30, 20]]);
    await waitFor(() =>
      expect([...zones[0]!.domNode.querySelectorAll("[data-source-finding]")].map((row) => row.textContent)).toEqual([
        "missing property 'fieldRef'json schema",
        "Unused parametergolangci-lint unparam",
      ]),
    );
    fireEvent.click(within(zones[0]!.domNode).getByText("missing property 'fieldRef'"));
    expect(onLineChange).toHaveBeenCalledWith(12);
  });

  it("aligns the focused thread with the editor's position of its line", async () => {
    mount();
    await waitFor(() => expect(fake.state.onMouseDown).toBeDefined());

    fake.state.onMouseDown!({ target: { position: { lineNumber: 12 } } });

    const focused = await screen.findByTestId("comment-focused-rail");
    // getTopForLineNumber(12) = 240 and jsdom reports every rect at 0.
    await waitFor(() => expect(focused).toHaveStyle({ top: "240px" }));
  });

  describe("with sourceComments", () => {
    const GUTTER = 2;
    const ranges = [{ id: "r:thread", startLine: 3, endLine: 4 }];
    async function setup() {
      const onSelect = vi.fn();
      const onCreate = vi.fn();
      mount({ findings: FINDINGS, sourceComments: { ranges, onSelect, onCreate } });
      await waitFor(() => expect(fake.state.actions).toHaveLength(1));
      const click = (lineNumber: number) => fake.state.mouseHandlers.forEach((handler) => handler({ target: { type: GUTTER, position: { lineNumber } } }));
      return { onSelect, onCreate, click };
    }

    it("marks each thread range in the gutter", async () => {
      await setup();
      expect(fake.state.decorations.at(-1)).toEqual({
        range: { startLineNumber: 3, startColumn: 1, endLineNumber: 4, endColumn: 1 },
        options: { isWholeLine: true, glyphMarginClassName: expect.stringContaining("bg-primary"), glyphMarginHoverMessage: { value: "Open comment" } },
      });
    });

    it("offers Comment on the selected lines, leaving out a last line the selection only reaches the start of", async () => {
      const { onCreate } = await setup();
      fake.state.actions[0]!.run();
      fake.state.selection = { startLineNumber: 3, endLineNumber: 5, endColumn: 1 };
      fake.state.actions[0]!.run();
      expect(onCreate.mock.calls).toEqual([[{ startLine: 3, endLine: 5 }], [{ startLine: 3, endLine: 4 }]]);
    });

    it("opens a thread from its gutter marker, starts one from an empty line, and leaves a finding's line alone", async () => {
      const { onSelect, onCreate, click } = await setup();
      click(4);
      click(8);
      click(12);
      expect({ selected: onSelect.mock.calls, created: onCreate.mock.calls }).toEqual({
        selected: [["r:thread"]],
        created: [[{ startLine: 8, endLine: 8 }]],
      });
    });
  });
});
