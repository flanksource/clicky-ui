import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "../../hooks/theme-provider";
import { UiFunction } from "../../icons";
import { GOMPLATE_DARK_THEME, GOMPLATE_LIGHT_THEME } from "../lang/index.ts";
import type { EvalRequest, EvalResponse } from "./api.ts";
import { ExpressionPlayground, type ExpressionPlaygroundProps } from "./ExpressionPlayground.tsx";
import { LANGUAGES, type PlaygroundLanguage } from "./languages.ts";

const fakeMonaco = { KeyMod: { CtrlCmd: 1 }, KeyCode: { Enter: 2 }, tag: "fake-monaco" };
const registerLanguages = vi.fn(() => ({ setSpec: vi.fn(), dispose: vi.fn() }));

vi.mock("monaco-editor", () => ({
  editor: { getModels: () => [], setModelMarkers: () => undefined },
  MarkerSeverity: { Error: 8 },
}));
vi.mock("../lang/index.ts", async (importActual) => ({
  ...(await importActual<typeof import("../lang/index.ts")>()),
  registerGomplateLanguages: (...args: unknown[]) => registerLanguages(...(args as [])),
}));
vi.mock("../../monaco/MonacoEditor", () => ({
  MonacoEditor: function FakeMonacoEditor(props: {
    value: string;
    onChange?: (value: string) => void;
    language: string;
    path: string;
    theme?: string;
    beforeMount?: (monaco: unknown) => void;
    onMount?: (editor: unknown, monaco: unknown) => void;
  }) {
    useEffect(() => {
      props.beforeMount?.(fakeMonaco);
      props.onMount?.({ addAction: () => ({ dispose: () => undefined }), getModel: () => ({ uri: { toString: () => props.path } }) }, fakeMonaco);
      // Mount-time only, like the real editor's first onMount.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return (
      <textarea
        aria-label={`editor ${props.path}`}
        data-language={props.language}
        data-theme-name={props.theme}
        value={props.value}
        onChange={(event) => props.onChange?.(event.target.value)}
      />
    );
  },
}));

const response = (overrides: Partial<EvalResponse> = {}): EvalResponse => ({ result: "42", durationMs: 1, ...overrides });

function formulaLanguage(overrides: Partial<PlaygroundLanguage> = {}): PlaygroundLanguage {
  return {
    id: "formula",
    label: "Formula",
    icon: UiFunction,
    section: "Formulas",
    editorLanguage: "formula-lang",
    evalLanguage: "formula",
    description: "A host formula language",
    editorRows: 3,
    evaluate: vi.fn(async (_request: EvalRequest) => response({ value: { total: 42 } })),
    registerEditorLanguage: vi.fn(),
    ...overrides,
  };
}

// One tree shape for render and rerender, so a rerender updates rather than remounts.
const element = (props: Partial<ExpressionPlaygroundProps> = {}, wrapper: (node: ReactNode) => ReactNode = (node) => node) => (
  <>{wrapper(
    <ExpressionPlayground
      executionMode="explicit"
      examples={[]}
      defaultValue={{ language: "formula", source: "total + tax", input: "total: 40" }}
      {...props}
    />,
  )}</>
);
const playground = (props: Partial<ExpressionPlaygroundProps> = {}, wrapper?: (node: ReactNode) => ReactNode) => render(element(props, wrapper));

// The toolbar's Run is first; the Result tab offers a second while a result is stale.
const run = () => fireEvent.click(screen.getAllByRole("button", { name: /^Run/ })[0]!);
const sourceEditor = () => screen.getByLabelText("editor inmemory://expressions/source");

afterEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe("ExpressionPlayground custom languages", () => {
  it("places the Run button directly under the expression editor, above the Input panel", () => {
    playground({ languages: [formulaLanguage()] });

    const runButton = screen.getAllByRole("button", { name: /^Run/ })[0]!;
    const expressionPane = sourceEditor().closest("section")!;
    const inputPane = screen.getByLabelText("editor inmemory://expressions/input.yaml").closest("section")!;
    const headerOf = (section: HTMLElement) => section.querySelector("header")!;

    expect([
      headerOf(expressionPane).contains(runButton),
      Boolean(sourceEditor().compareDocumentPosition(runButton) & Node.DOCUMENT_POSITION_FOLLOWING),
      Boolean(runButton.compareDocumentPosition(inputPane) & Node.DOCUMENT_POSITION_FOLLOWING),
    ]).toEqual([false, true, true]);
  });

  it("edits in the host's Monaco language and evaluates with the host language's own evaluator", async () => {
    const language = formulaLanguage();
    const hostEvaluate = vi.fn(async () => response({ result: "wrong evaluator" }));
    playground({ languages: [language], evaluate: hostEvaluate });

    run();

    await waitFor(() => expect(language.evaluate).toHaveBeenCalledWith(
      { language: "formula", source: "total + tax", input: "total: 40" },
      expect.any(AbortSignal),
    ));
    expect([sourceEditor().dataset.language, hostEvaluate.mock.calls.length]).toEqual(["formula-lang", 0]);
  });

  it("keeps the playground-wide evaluate for a built-in language that names none", async () => {
    const hostEvaluate = vi.fn(async () => response({ result: "from host" }));
    playground({ languages: LANGUAGES.slice(0, 1), evaluate: hostEvaluate, defaultValue: { language: "cel", source: "1 + 1", input: "" } });

    run();

    await waitFor(() => expect(hostEvaluate).toHaveBeenCalledWith({ language: "cel", source: "1 + 1", input: "" }, expect.any(AbortSignal)));
  });

  it("lets the host register its language with the Monaco instance before the editor mounts", () => {
    const language = formulaLanguage();
    playground({ languages: [language] });

    expect(language.registerEditorLanguage).toHaveBeenCalledWith(fakeMonaco);
  });

  it("registers a language that joins the offered list after mount, once", () => {
    const first = formulaLanguage();
    const later = formulaLanguage({ id: "later", evalLanguage: "later", registerEditorLanguage: vi.fn() });
    const { rerender } = playground({ languages: [first] });

    rerender(element({ languages: [first, later] }));
    rerender(element({ languages: [first, later] }));

    expect([first.registerEditorLanguage, later.registerEditorLanguage].map((register) => (register as ReturnType<typeof vi.fn>).mock.calls.length)).toEqual([1, 1]);
  });

  it("shows the host evaluator's failure in the Result tab", async () => {
    playground({ languages: [formulaLanguage({ evaluate: async () => { throw new Error("formula service down"); } })] });

    run();

    expect(await screen.findByText(/formula service down/)).toBeTruthy();
  });
});

describe("ExpressionPlayground editor theme", () => {
  it.each([
    ["light", GOMPLATE_LIGHT_THEME],
    ["dark", GOMPLATE_DARK_THEME],
  ] as const)("asks Monaco for the gomplate %s theme from the ThemeProvider, with no observer or global reset", (stored, expected) => {
    window.localStorage.setItem("clicky-ui-theme", stored);
    playground({ languages: [formulaLanguage()] }, (node) => <ThemeProvider>{node}</ThemeProvider>);

    expect(sourceEditor().dataset.themeName).toBe(expected);
    expect(screen.getByLabelText("editor inmemory://expressions/input.yaml").dataset.themeName).toBe(expected);
  });

  it("uses the host language's own themes when it names them", () => {
    window.localStorage.setItem("clicky-ui-theme", "dark");
    playground({ languages: [formulaLanguage({ themes: { light: "formula-light", dark: "formula-dark" } })] }, (node) => <ThemeProvider>{node}</ThemeProvider>);

    expect(sourceEditor().dataset.themeName).toBe("formula-dark");
  });
});

describe("ExpressionPlayground result renderer slot", () => {
  it("hands the host the evaluator state and the default result to render or wrap", async () => {
    const renderResult = vi.fn(({ evaluator, defaultResult, state }: Parameters<NonNullable<ExpressionPlaygroundProps["renderResult"]>>[0]) => (
      <div data-testid="custom-result">
        <span>{`total=${(evaluator.response?.value as { total: number } | undefined)?.total ?? "none"}`}</span>
        <span>{`source=${state.source}`}</span>
        {defaultResult}
      </div>
    ));
    playground({ languages: [formulaLanguage()], renderResult });

    run();

    const custom = await screen.findByTestId("custom-result");
    await waitFor(() => expect(within(screen.getByTestId("custom-result")).getByText("total=42")).toBeTruthy());
    // The built-in panel renders the raw result in a <pre>; it sits inside the host's wrapper.
    expect(within(custom).getAllByText("42").map((node) => node.tagName)).toContain("PRE");
  });

  it("shows the built-in result when the host gives no renderer", async () => {
    playground({ languages: [formulaLanguage()] });

    run();

    expect((await screen.findAllByText("42")).map((node) => node.tagName)).toContain("PRE");
  });
});

describe("ExpressionPlayground extra tabs", () => {
  const trace = (overrides: Record<string, unknown> = {}) => ({
    id: "trace",
    label: "Trace",
    render: ({ state, evaluator }: { state: { source: string }; evaluator: { response: EvalResponse | null } }) => (
      <div data-testid="trace-body">{`trace of ${state.source}: ${evaluator.response?.result ?? "not run"}`}</div>
    ),
    ...overrides,
  });

  it("appends host tabs after the built-in ones and renders the selected one with the playground state", async () => {
    playground({ languages: [formulaLanguage()], tabs: [trace()] });
    run();
    await screen.findAllByText("42");

    const labels = screen.getAllByRole("tab").map((tab) => tab.textContent);
    expect(labels.at(-1)).toContain("Trace");

    fireEvent.click(screen.getByRole("tab", { name: /Trace/ }));

    expect(screen.getByTestId("trace-body").textContent).toBe("trace of total + tax: 42");
  });

  it("lets a tab edit the playground through update", () => {
    playground({
      languages: [formulaLanguage()],
      tabs: [{ id: "snippets", label: "Snippets", render: ({ update }) => <button type="button" onClick={() => update({ source: "from snippet" })}>Insert</button> }],
    });

    fireEvent.click(screen.getByRole("tab", { name: /Snippets/ }));
    fireEvent.click(screen.getByRole("button", { name: "Insert" }));

    expect((sourceEditor() as HTMLTextAreaElement).value).toBe("from snippet");
  });

  it("shows a tab's count badge", () => {
    playground({ languages: [formulaLanguage()], tabs: [trace({ count: 3 })] });

    expect(screen.getByRole("tab", { name: /Trace/ }).textContent).toContain("3");
  });

  it("hides a tab for languages it is not visible for, and returns to Result if it was selected", () => {
    const formula = formulaLanguage();
    const other = formulaLanguage({ id: "other", label: "Other", evalLanguage: "other", editorLanguage: "other-lang" });
    const tabs = [trace({ visible: (language: PlaygroundLanguage) => language.id === "formula" })];
    const controlled = (language: string) => element({ languages: [formula, other], tabs, value: { language, source: "x", input: "" } });
    const { rerender } = render(controlled("formula"));
    fireEvent.click(screen.getByRole("tab", { name: /Trace/ }));

    rerender(controlled("other"));

    expect([screen.queryByRole("tab", { name: /Trace/ }), screen.queryByTestId("trace-body")]).toEqual([null, null]);
  });

  it("rejects a tab that reuses a built-in tab id", () => {
    expect(() => playground({ languages: [formulaLanguage()], tabs: [trace({ id: "graph" })] })).toThrow(/graph/);
  });

  it("rejects two tabs with the same id", () => {
    expect(() => playground({ languages: [formulaLanguage()], tabs: [trace(), trace()] })).toThrow(/trace/);
  });
});
