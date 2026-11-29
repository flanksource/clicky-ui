import { render } from "@testing-library/react";
import { useEffect } from "react";
import { describe, expect, it, vi } from "vitest";
import { MonacoEditor } from "./MonacoEditor";
import { MonacoProvider } from "./MonacoProvider";

type FakeEditor = { getValue: () => string; setValue: (value: string) => void };

// Stands in for @monaco-editor/react's Editor: with keepCurrentModel it mounts
// onto the model already registered at `path`, which holds `modelText`.
const mounted: { editor?: FakeEditor } = {};
let modelText = "";
let editorOptions: Record<string, unknown> = {};

vi.mock("monaco-editor", () => ({}));
vi.mock("@monaco-editor/react", () => ({
  loader: { config: () => undefined },
  default: function FakeMonacoEditor({ onMount, options, height }: { onMount?: (editor: FakeEditor, monaco: unknown) => void; options?: Record<string, unknown>; height?: string }) {
    editorOptions = { ...(options ?? {}), height };
    useEffect(() => {
      const editor: FakeEditor = {
        getValue: () => modelText,
        setValue: vi.fn((value: string) => {
          modelText = value;
        }),
      };
      mounted.editor = editor;
      onMount?.(editor, {});
    }, []);
    return null;
  },
}));

function mount(value: string, onMount = vi.fn()) {
  render(
    <MonacoProvider getWorker={() => ({}) as Worker}>
      <MonacoEditor value={value} onChange={vi.fn()} language="yaml" path="request.yaml" onMount={onMount} />
    </MonacoProvider>,
  );
  return onMount;
}

describe("MonacoEditor", () => {
  it("configures a read-only viewer without an edit callback", () => {
    render(<MonacoProvider getWorker={() => ({}) as Worker}>
      <MonacoEditor value="package example\n" language="go" path="file:///example.go" readOnly />
    </MonacoProvider>);

    expect(editorOptions.readOnly).toBe(true);
  });

  // A percentage height needs a frame with a height of its own, and an in-flow
  // editor's measured pixel width widened shrink-to-fit ancestors.
  it("sizes its frame to the requested height and fills it with an out-of-flow editor", () => {
    const { container } = render(<MonacoProvider getWorker={() => ({}) as Worker}>
      <MonacoEditor value="" language="go" path="file:///sized.go" readOnly height="100%" />
    </MonacoProvider>);
    const frame = container.querySelector<HTMLElement>("[data-slot=monaco-editor]");

    expect([frame?.style.height, frame?.classList.contains("relative"), frame?.classList.contains("min-w-0"), frame?.firstElementChild?.className, editorOptions.height])
      .toEqual(["100%", true, true, "absolute inset-0", "100%"]);
  });

  it("shows the current value when it remounts onto a kept model holding older text", () => {
    modelText = "user: before the form edit\n";

    const onMount = mount("user: after the form edit\n");

    expect(modelText).toBe("user: after the form edit\n");
    expect(onMount).toHaveBeenCalledWith(mounted.editor, {});
  });

  it("leaves a kept model that already matches untouched, preserving its undo history", () => {
    modelText = "user: unchanged\n";

    mount("user: unchanged\n");

    expect(mounted.editor?.setValue).not.toHaveBeenCalled();
  });
});
