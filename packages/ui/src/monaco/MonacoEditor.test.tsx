import { act, render } from "@testing-library/react";
import { useEffect } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "../hooks/theme-provider";
import { useModalStack } from "../overlay/modalStack";
import { zIndex } from "../overlay/zIndex";
import { MonacoEditor } from "./MonacoEditor";
import { MonacoProvider } from "./MonacoProvider";
import type { MonacoEditorProps } from "./types";

type FakeModel = { uri: { toString: () => string }; getLanguageId: () => string };
type FakeEditor = {
  getValue: () => string;
  setValue: (value: string) => void;
  getModel: () => FakeModel;
  getContentHeight: () => number;
  onDidContentSizeChange: (listener: () => void) => { dispose: () => void };
  onDidChangeModel: () => { dispose: () => void };
  onDidChangeModelLanguage: () => { dispose: () => void };
  onDidDispose: (listener: () => void) => { dispose: () => void };
  contentHeight: number;
  growTo: (height: number) => void;
  dispose: () => void;
};
type CompletionProvider = { provideCompletionItems: (model: FakeModel, position: unknown, context: unknown, token: unknown) => unknown };

// Stands in for @monaco-editor/react's Editor: with keepCurrentModel it mounts
// onto the model already registered at `path`, which holds `modelText`.
const mounted: { editor?: FakeEditor } = {};
let modelText = "";
let editorProps: { options: Record<string, unknown>; height?: string; theme?: string; path?: string } = { options: {} };
const providers: { language: string; provider: CompletionProvider; dispose: ReturnType<typeof vi.fn> }[] = [];
const fakeMonaco = {
  languages: {
    registerCompletionItemProvider: (language: string, provider: CompletionProvider) => {
      const entry = { language, provider, dispose: vi.fn() };
      providers.push(entry);
      return { dispose: entry.dispose };
    },
  },
};

vi.mock("monaco-editor", () => ({}));
vi.mock("@monaco-editor/react", () => ({
  loader: { config: () => undefined },
  default: function FakeMonacoEditor({ onMount, options, height, theme, path, language, value }: {
    onMount?: (editor: FakeEditor, monaco: unknown) => void;
    value?: string;
    options?: Record<string, unknown>;
    height?: string;
    theme?: string;
    path?: string;
    language?: string;
  }) {
    editorProps = { options: options ?? {}, ...(height ? { height } : {}), ...(theme ? { theme } : {}), ...(path ? { path } : {}) };
    useEffect(() => {
      const sizeListeners = new Set<() => void>();
      const disposeListeners = new Set<() => void>();
      const editor: FakeEditor = {
        getValue: () => modelText,
        setValue: vi.fn((value: string) => {
          modelText = value;
        }),
        getModel: () => ({ uri: { toString: () => `inmemory://${path}` }, getLanguageId: () => language ?? "plaintext" }),
        getContentHeight: () => editor.contentHeight,
        onDidContentSizeChange: (listener) => {
          sizeListeners.add(listener);
          return { dispose: () => sizeListeners.delete(listener) };
        },
        onDidChangeModel: () => ({ dispose: () => undefined }),
        onDidChangeModelLanguage: () => ({ dispose: () => undefined }),
        onDidDispose: (listener) => {
          disposeListeners.add(listener);
          return { dispose: () => disposeListeners.delete(listener) };
        },
        // Monaco reports the content it already holds, one 20px row per line.
        contentHeight: (value ?? "").split("\n").length * 20,
        growTo: (next) => {
          editor.contentHeight = next;
          for (const listener of sizeListeners) listener();
        },
        dispose: () => {
          for (const listener of disposeListeners) listener();
        },
      };
      mounted.editor = editor;
      onMount?.(editor, fakeMonaco);
      return () => editor.dispose();
    }, []);
    return null;
  },
}));

const withProvider = (props: Partial<MonacoEditorProps> & Pick<MonacoEditorProps, "path" | "language">) => (
  <MonacoProvider getWorker={() => ({}) as Worker}>
    <MonacoEditor value="" readOnly {...props} />
  </MonacoProvider>
);

function mount(value: string, onMount = vi.fn()) {
  render(
    <MonacoProvider getWorker={() => ({}) as Worker}>
      <MonacoEditor value={value} onChange={vi.fn()} language="yaml" path="request.yaml" onMount={onMount} />
    </MonacoProvider>,
  );
  return onMount;
}

const frameOf = (container: HTMLElement) => container.querySelector<HTMLElement>("[data-slot=monaco-editor]");
const ask = (provider: CompletionProvider, path: string) =>
  provider.provideCompletionItems({ uri: { toString: () => `inmemory://${path}` }, getLanguageId: () => "formula" }, {}, {}, {});

describe("MonacoEditor", () => {
  it("configures a read-only viewer without an edit callback", () => {
    render(withProvider({ value: "package example\n", language: "go", path: "file:///example.go" }));

    expect(editorProps.options.readOnly).toBe(true);
  });

  // A percentage height needs a frame with a height of its own, and an in-flow
  // editor's measured pixel width widened shrink-to-fit ancestors.
  it("sizes its frame to the requested height and fills it with an out-of-flow editor", () => {
    const { container } = render(withProvider({ language: "go", path: "file:///sized.go", height: "100%" }));
    const frame = frameOf(container);

    expect([frame?.style.height, frame?.classList.contains("relative"), frame?.classList.contains("min-w-0"), frame?.firstElementChild?.className, editorProps.height])
      .toEqual(["100%", true, true, "absolute inset-0", "100%"]);
  });

  it("shows the current value when it remounts onto a kept model holding older text", () => {
    modelText = "user: before the form edit\n";

    const onMount = mount("user: after the form edit\n");

    expect(modelText).toBe("user: after the form edit\n");
    expect(onMount).toHaveBeenCalledWith(mounted.editor, fakeMonaco);
  });

  it("leaves a kept model that already matches untouched, preserving its undo history", () => {
    modelText = "user: unchanged\n";

    mount("user: unchanged\n");

    expect(mounted.editor?.setValue).not.toHaveBeenCalled();
  });
});

describe("MonacoEditor theme", () => {
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  it("passes the theme prop through to Monaco", () => {
    render(withProvider({ language: "formula", path: "theme-explicit.formula", theme: "formula-dark" }));

    expect(editorProps.theme).toBe("formula-dark");
  });

  it("follows the ThemeProvider (data-theme) by default, never a .dark class", () => {
    document.documentElement.classList.remove("dark");
    window.localStorage.setItem("clicky-ui-theme", "dark");
    render(<ThemeProvider>{withProvider({ language: "yaml", path: "theme-default.yaml" })}</ThemeProvider>);

    expect(editorProps.theme).toBe("vs-dark");
  });

  it("does not reset another editor's requested theme when an editor without one mounts", () => {
    render(<>
      {withProvider({ language: "formula", path: "themed.formula", theme: "formula-dark" })}
      {withProvider({ language: "yaml", path: "plain.yaml" })}
    </>);

    expect(editorProps.theme).toBe("formula-dark");
  });
});

describe("MonacoEditor options", () => {
  it("merges options over the defaults", () => {
    render(withProvider({ language: "formula", path: "options.formula", options: { fontSize: 11, lineNumbers: "off" } }));

    expect(editorProps.options).toMatchObject({ fontSize: 11, lineNumbers: "off", tabSize: 2, automaticLayout: true, readOnly: true });
  });

  it.each([
    ["readOnly", { readOnly: false }, /readOnly prop/],
    ["overflowWidgetsDomNode", { overflowWidgetsDomNode: document.createElement("div") }, /overflowWidgets prop/],
  ])("rejects %s in options, which has a dedicated prop", (_name, options, message) => {
    expect(() => render(withProvider({ language: "yaml", path: "bad-options.yaml", options }))).toThrow(message);
  });
});

describe("MonacoEditor minLines and maxLines", () => {
  // Frame = lines * lineHeight (20) + 2px border, since the frame is border-box.
  const heightFor = (lines: number) => `${lines * 20 + 2}px`;

  it.each([
    ["pads a short value up to minLines", "one", 3, 6, heightFor(3)],
    ["tracks the value's lines until maxLines", "1\n2\n3\n4\n5", 3, 6, heightFor(5)],
    ["stops growing at maxLines", "1\n2\n3\n4\n5\n6\n7\n8\n9", 3, 6, heightFor(6)],
  ])("%s", (_name, value, minLines, maxLines, expected) => {
    const { container } = render(withProvider({ value, language: "formula", path: `lines-${expected}.formula`, minLines, maxLines }));

    expect(frameOf(container)?.style.height).toBe(expected);
  });

  it("follows the content height Monaco reports, so wrapped lines count, within the bounds", () => {
    const { container } = render(withProvider({ value: "one long wrapped line", language: "formula", path: "wrapped.formula", minLines: 2, maxLines: 5 }));

    act(() => mounted.editor?.growTo(80));
    expect(frameOf(container)?.style.height).toBe("82px");

    act(() => mounted.editor?.growTo(500));
    expect(frameOf(container)?.style.height).toBe(heightFor(5));

    act(() => mounted.editor?.growTo(10));
    expect(frameOf(container)?.style.height).toBe(heightFor(2));
  });

  it("includes configured padding in the bounds", () => {
    const { container } = render(withProvider({
      value: "", language: "formula", path: "padded.formula", minLines: 2, maxLines: 4, options: { padding: { top: 8, bottom: 8 } },
    }));

    expect(frameOf(container)?.style.height).toBe("58px");
  });

  it("rejects an explicit height alongside line bounds", () => {
    expect(() => render(withProvider({ language: "yaml", path: "both.yaml", height: "10rem", minLines: 2 }))).toThrow(/height/);
  });

  it("rejects minLines above maxLines", () => {
    expect(() => render(withProvider({ language: "yaml", path: "inverted.yaml", minLines: 5, maxLines: 2 }))).toThrow(/minLines/);
  });
});

function OpenModal() {
  useModalStack(true);
  return null;
}

describe("MonacoEditor overflowWidgets floating", () => {
  it("leaves Monaco's widgets inside the editor by default", () => {
    render(withProvider({ language: "formula", path: "inline.formula" }));

    expect([editorProps.options.overflowWidgetsDomNode, editorProps.options.fixedOverflowWidgets]).toEqual([undefined, undefined]);
  });

  it("mounts the overflow widgets into a fixed layer above the popover floor, and removes it on unmount", () => {
    const { unmount } = render(withProvider({ language: "formula", path: "floating.formula", overflowWidgets: "floating" }));
    const node = editorProps.options.overflowWidgetsDomNode as HTMLElement;

    expect([editorProps.options.fixedOverflowWidgets, node.isConnected, node.style.position, node.style.zIndex]).toEqual([true, true, "fixed", String(zIndex.popover)]);

    unmount();
    expect(node.isConnected).toBe(false);
  });

  it("renders above an open modal and tracks it opening", () => {
    const harness = (modal: boolean) => (
      <>
        {modal ? <OpenModal /> : null}
        {withProvider({ language: "formula", path: "modal.formula", overflowWidgets: "floating" })}
      </>
    );
    const { rerender } = render(harness(false));
    const node = editorProps.options.overflowWidgetsDomNode as HTMLElement;
    expect(node.style.zIndex).toBe(String(zIndex.popover));

    rerender(harness(true));

    expect(Number(node.style.zIndex)).toBe(zIndex.modal + zIndex.popoverOverModalOffset);
  });
});

describe("MonacoEditor completions", () => {
  it("registers one provider per language and answers each editor from its own source", () => {
    providers.length = 0;
    render(<>
      {withProvider({ language: "formula", path: "a.formula", completions: () => ({ suggestions: [{ label: "from-a" } as never] }) })}
      {withProvider({ language: "formula", path: "b.formula", completions: () => ({ suggestions: [{ label: "from-b" } as never] }) })}
    </>);

    expect(providers).toHaveLength(1);
    expect([ask(providers[0]!.provider, "a.formula"), ask(providers[0]!.provider, "b.formula")]).toEqual([
      { suggestions: [{ label: "from-a" }] },
      { suggestions: [{ label: "from-b" }] },
    ]);
  });

  it("uses the latest completions prop without re-registering", () => {
    providers.length = 0;
    const { rerender } = render(withProvider({ language: "formula", path: "latest.formula", completions: () => ({ suggestions: [{ label: "old" } as never] }) }));

    rerender(withProvider({ language: "formula", path: "latest.formula", completions: () => ({ suggestions: [{ label: "new" } as never] }) }));

    expect([providers.length, ask(providers[0]!.provider, "latest.formula")]).toEqual([1, { suggestions: [{ label: "new" }] }]);
  });

  it("releases the provider when the editor unmounts, leaving nothing to leak into later editors", () => {
    providers.length = 0;
    const { unmount } = render(withProvider({ language: "formula", path: "gone.formula", completions: () => ({ suggestions: [] }) }));

    unmount();

    expect(providers[0]?.dispose).toHaveBeenCalledTimes(1);
  });

  it("registers nothing for an editor without completions", () => {
    providers.length = 0;
    render(withProvider({ language: "formula", path: "none.formula" }));

    expect(providers).toHaveLength(0);
  });

  it("registers the trigger characters the editor asks for", () => {
    providers.length = 0;
    render(withProvider({ language: "formula", path: "trigger.formula", completions: () => ({ suggestions: [] }), completionTriggerCharacters: [".", "["] }));

    expect(providers.map(({ provider }) => (provider as { triggerCharacters?: string[] }).triggerCharacters)).toEqual([[".", "["]]);
  });
});
