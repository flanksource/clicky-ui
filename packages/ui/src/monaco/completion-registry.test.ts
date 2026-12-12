import { describe, expect, it, vi } from "vitest";
import {
  attachEditorCompletions,
  registerCompletionSource,
  type MonacoCompletionSource,
} from "./completion-registry";

type Provider = {
  triggerCharacters?: string[];
  provideCompletionItems: (model: FakeModel, position: unknown, context: unknown, token: unknown) => unknown;
};
type FakeModel = { uri: { toString: () => string }; getLanguageId: () => string };

function fakeMonaco() {
  const registered: { language: string; provider: Provider; dispose: ReturnType<typeof vi.fn> }[] = [];
  const monaco = {
    languages: {
      registerCompletionItemProvider: vi.fn((language: string, provider: Provider) => {
        const entry = { language, provider, dispose: vi.fn() };
        registered.push(entry);
        return { dispose: entry.dispose };
      }),
    },
  };
  return { monaco, registered };
}

const model = (uri: string, language = "formula"): FakeModel => ({ uri: { toString: () => uri }, getLanguageId: () => language });
const labelled = (label: string): MonacoCompletionSource => () => ({ suggestions: [{ label } as never] });
const ask = (provider: Provider, target: FakeModel) => provider.provideCompletionItems(target, {}, {}, {});

describe("registerCompletionSource", () => {
  it("registers one provider per language and answers each model from its own source", () => {
    const { monaco, registered } = fakeMonaco();
    registerCompletionSource(monaco, { language: "formula", modelUri: "inmemory://a", source: labelled("from-a") });
    registerCompletionSource(monaco, { language: "formula", modelUri: "inmemory://b", source: labelled("from-b") });

    expect(registered).toHaveLength(1);
    const [{ provider }] = registered as [(typeof registered)[number]];
    expect([
      ask(provider, model("inmemory://a")),
      ask(provider, model("inmemory://b")),
      ask(provider, model("inmemory://other")),
    ]).toEqual([
      { suggestions: [{ label: "from-a" }] },
      { suggestions: [{ label: "from-b" }] },
      { suggestions: [] },
    ]);
  });

  it("keeps the provider while another editor still uses the language and disposes it after the last", () => {
    const { monaco, registered } = fakeMonaco();
    const releaseA = registerCompletionSource(monaco, { language: "formula", modelUri: "inmemory://a", source: labelled("a") });
    const releaseB = registerCompletionSource(monaco, { language: "formula", modelUri: "inmemory://b", source: labelled("b") });

    releaseA();
    expect(registered[0]?.dispose).not.toHaveBeenCalled();
    expect(ask(registered[0]!.provider, model("inmemory://a"))).toEqual({ suggestions: [] });

    releaseB();
    expect(registered[0]?.dispose).toHaveBeenCalledTimes(1);
  });

  it("re-registers with the union of trigger characters when a later editor needs more", () => {
    const { monaco, registered } = fakeMonaco();
    registerCompletionSource(monaco, { language: "formula", modelUri: "inmemory://a", source: labelled("a"), triggerCharacters: ["."] });
    registerCompletionSource(monaco, { language: "formula", modelUri: "inmemory://b", source: labelled("b"), triggerCharacters: ["[", "."] });

    expect(registered.map((entry) => entry.provider.triggerCharacters)).toEqual([["."], [".", "["]]);
    expect(registered[0]?.dispose).toHaveBeenCalledTimes(1);
    expect(registered[1]?.dispose).not.toHaveBeenCalled();
  });

  it("answers a model shared by two editors from the most recent source until it is released", () => {
    const { monaco, registered } = fakeMonaco();
    registerCompletionSource(monaco, { language: "formula", modelUri: "inmemory://shared", source: labelled("first") });
    const releaseSecond = registerCompletionSource(monaco, { language: "formula", modelUri: "inmemory://shared", source: labelled("second") });
    const provider = registered[0]!.provider;

    expect(ask(provider, model("inmemory://shared"))).toEqual({ suggestions: [{ label: "second" }] });
    releaseSecond();
    expect(ask(provider, model("inmemory://shared"))).toEqual({ suggestions: [{ label: "first" }] });
  });

  it("fails loudly when released twice", () => {
    const { monaco } = fakeMonaco();
    const release = registerCompletionSource(monaco, { language: "formula", modelUri: "inmemory://a", source: labelled("a") });
    release();
    expect(() => release()).toThrow(/already released/);
  });
});

describe("attachEditorCompletions", () => {
  function fakeEditor(initial: FakeModel) {
    let current: FakeModel | null = initial;
    const modelListeners: (() => void)[] = [];
    const languageListeners: (() => void)[] = [];
    const disposeListeners: (() => void)[] = [];
    return {
      editor: {
        getModel: () => current,
        onDidChangeModel: (listener: () => void) => (modelListeners.push(listener), { dispose: vi.fn() }),
        onDidChangeModelLanguage: (listener: () => void) => (languageListeners.push(listener), { dispose: vi.fn() }),
        onDidDispose: (listener: () => void) => (disposeListeners.push(listener), { dispose: vi.fn() }),
      },
      switchModel(next: FakeModel) {
        current = next;
        for (const listener of modelListeners) listener();
      },
      changeLanguage() {
        for (const listener of languageListeners) listener();
      },
      dispose() {
        for (const listener of disposeListeners) listener();
      },
    };
  }

  it("follows the editor to a new model and language, and releases when the editor is disposed", () => {
    const { monaco, registered } = fakeMonaco();
    const first = model("inmemory://one", "formula");
    const handle = fakeEditor(first);
    let language = "formula";
    first.getLanguageId = () => language;
    attachEditorCompletions(monaco, handle.editor as never, { source: () => labelled("live"), triggerCharacters: [] });

    expect(registered.map((entry) => entry.language)).toEqual(["formula"]);

    const second = model("inmemory://two", "formula");
    handle.switchModel(second);
    expect(ask(registered[0]!.provider, second)).toEqual({ suggestions: [{ label: "live" }] });
    expect(ask(registered[0]!.provider, first)).toEqual({ suggestions: [] });

    language = "other";
    second.getLanguageId = () => language;
    handle.changeLanguage();
    expect(registered.map((entry) => entry.language)).toEqual(["formula", "other"]);
    expect(registered[0]?.dispose).toHaveBeenCalledTimes(1);

    handle.dispose();
    expect(registered[1]?.dispose).toHaveBeenCalledTimes(1);
  });

  it("dispatches to whichever source the editor currently reads, without re-registering", () => {
    const { monaco, registered } = fakeMonaco();
    const target = model("inmemory://one");
    const handle = fakeEditor(target);
    let current = labelled("before");
    attachEditorCompletions(monaco, handle.editor as never, { source: () => current, triggerCharacters: [] });

    current = labelled("after");

    expect(ask(registered[0]!.provider, target)).toEqual({ suggestions: [{ label: "after" }] });
    expect(registered).toHaveLength(1);
  });
});
