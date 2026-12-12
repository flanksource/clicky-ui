import type { editor, IDisposable, languages, CancellationToken, Position } from "monaco-editor";
import type { Monaco } from "@monaco-editor/react";

export type MonacoCompletionRequest = {
  model: editor.ITextModel;
  position: Position;
  context: languages.CompletionContext;
  token: CancellationToken;
};

/** Answers completion requests for the one editor (model) it was given to. */
export type MonacoCompletionSource = (request: MonacoCompletionRequest) => languages.ProviderResult<languages.CompletionList>;

type Host = { languages: Pick<Monaco["languages"], "registerCompletionItemProvider"> };
type Entry = { source: MonacoCompletionSource };
type LanguageRegistration = {
  /** Newest last: two editors on one model answer from the most recent. */
  byModel: Map<string, Entry[]>;
  triggerCharacters: Set<string>;
  provider: IDisposable;
};

// Monaco's completion providers are global per language, so N editors each
// registering their own makes every editor offer every other editor's items,
// N times over. One provider per language dispatches by model instead.
const registrations = new WeakMap<object, Map<string, LanguageRegistration>>();

function registrationsFor(monaco: Host): Map<string, LanguageRegistration> {
  let languagesRegistered = registrations.get(monaco.languages);
  if (!languagesRegistered) {
    languagesRegistered = new Map();
    registrations.set(monaco.languages, languagesRegistered);
  }
  return languagesRegistered;
}

function registerProvider(monaco: Host, language: string, byModel: LanguageRegistration["byModel"], triggerCharacters: Set<string>): IDisposable {
  return monaco.languages.registerCompletionItemProvider(language, {
    triggerCharacters: [...triggerCharacters],
    provideCompletionItems(model, position, context, token) {
      const entry = byModel.get(model.uri.toString())?.at(-1);
      return entry ? entry.source({ model, position, context, token }) : { suggestions: [] };
    },
  });
}

export type RegisterCompletionSourceOptions = {
  language: string;
  /** `model.uri.toString()` of the editor's model. */
  modelUri: string;
  source: MonacoCompletionSource;
  triggerCharacters?: readonly string[];
};

/**
 * Registers `source` for the model at `modelUri`, creating the language's one
 * shared provider on first use. Returns a release function; the provider is
 * disposed when the last source for the language is released.
 */
export function registerCompletionSource(monaco: Host, { language, modelUri, source, triggerCharacters = [] }: RegisterCompletionSourceOptions): () => void {
  const all = registrationsFor(monaco);
  let registration = all.get(language);
  const wanted = triggerCharacters.filter((character) => !registration?.triggerCharacters.has(character));

  if (!registration) {
    const triggers = new Set(triggerCharacters);
    const byModel: LanguageRegistration["byModel"] = new Map();
    registration = { byModel, triggerCharacters: triggers, provider: registerProvider(monaco, language, byModel, triggers) };
    all.set(language, registration);
  } else if (wanted.length > 0) {
    // Trigger characters are fixed when a provider registers, so a later editor
    // that needs more replaces it with one covering both.
    for (const character of wanted) registration.triggerCharacters.add(character);
    registration.provider.dispose();
    registration.provider = registerProvider(monaco, language, registration.byModel, registration.triggerCharacters);
  }

  const entry: Entry = { source };
  const stack = registration.byModel.get(modelUri) ?? [];
  stack.push(entry);
  registration.byModel.set(modelUri, stack);

  let released = false;
  const owner = registration;
  return () => {
    if (released) throw new Error(`completion source for ${modelUri} (${language}) was already released`);
    released = true;
    const entries = owner.byModel.get(modelUri);
    if (!entries) throw new Error(`completion source for ${modelUri} (${language}) is not registered`);
    entries.splice(entries.indexOf(entry), 1);
    if (entries.length === 0) owner.byModel.delete(modelUri);
    if (owner.byModel.size === 0) {
      owner.provider.dispose();
      all.delete(language);
    }
  };
}

type AttachableEditor = Pick<editor.IStandaloneCodeEditor, "getModel" | "onDidChangeModel" | "onDidChangeModelLanguage" | "onDidDispose">;

export type AttachEditorCompletionsOptions = {
  /** Read on every request, so a prop that changes each render needs no re-registration. */
  source: () => MonacoCompletionSource | undefined;
  triggerCharacters: readonly string[];
};

/**
 * Keeps an editor's completion source registered under its current model and
 * language, following the editor when either changes. Releases on dispose or
 * the returned function, whichever comes first.
 */
export function attachEditorCompletions(monaco: Host, editorInstance: AttachableEditor, { source, triggerCharacters }: AttachEditorCompletionsOptions): () => void {
  let release: (() => void) | null = null;
  const attach = () => {
    const model = editorInstance.getModel();
    // Register the new model before releasing the old one, so switching models
    // within a language keeps the shared provider instead of recreating it.
    const next = model
      ? registerCompletionSource(monaco, {
          language: model.getLanguageId(),
          modelUri: model.uri.toString(),
          triggerCharacters,
          source: (request) => {
            const current = source();
            return current ? current(request) : { suggestions: [] };
          },
        })
      : null;
    release?.();
    release = next;
  };
  attach();

  const listeners = [editorInstance.onDidChangeModel(attach), editorInstance.onDidChangeModelLanguage(attach)];
  let detached = false;
  const detach = () => {
    if (detached) return;
    detached = true;
    for (const listener of listeners) listener.dispose();
    release?.();
    release = null;
  };
  const disposeListener = editorInstance.onDidDispose(detach);
  return () => {
    disposeListener.dispose();
    detach();
  };
}
