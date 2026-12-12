import type { ReactNode } from "react";
import type { editor } from "monaco-editor";
import type { Monaco } from "@monaco-editor/react";
import type { JsonSchemaObject } from "../components/json-schema-form-types";
import type { MonacoCompletionSource } from "./completion-registry";

export type MonacoValidationStatus = "loading" | "valid" | "invalid" | "unavailable";

export type MonacoValidationState = {
  status: MonacoValidationStatus;
  errors: string[];
};

export type MonacoWorkerFactory = (label: string) => Worker;

export type MonacoProviderProps = {
  getWorker: MonacoWorkerFactory;
  children: ReactNode;
};

export type MonacoEditorProps = {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  language: string;
  path: string;
  height?: string | number;
  /**
   * A Monaco theme name: a built-in (`vs`, `vs-dark`, `hc-black`) or one the
   * host defined with `monaco.editor.defineTheme` in `beforeMount`.
   *
   * Monaco's theme is global, not per-editor. Without this prop the theme
   * follows clicky-ui's `ThemeProvider`; with it, the requested theme applies to
   * the page, and an editor mounting with no theme keeps it rather than
   * resetting it. When several editors request different themes the one mounted
   * (or changed) last wins.
   */
  theme?: string;
  /**
   * Monaco construction options, merged over clicky-ui's defaults. `readOnly`
   * and `overflowWidgetsDomNode` have their own props and are rejected here.
   * Memoise the object: a new identity each render calls `updateOptions` again.
   */
  options?: editor.IStandaloneEditorConstructionOptions;
  /**
   * Auto-height: the editor grows with its content from `minLines` (default 1)
   * to `maxLines` (default unbounded), then scrolls. Cannot be combined with
   * `height`.
   */
  minLines?: number;
  maxLines?: number;
  /**
   * `"floating"` renders Monaco's overflow widgets (suggest, hover, parameter
   * hints) into a fixed layer outside the editor, so the editor's own
   * `overflow-hidden` frame and any scrolling ancestor cannot clip them, and
   * stacked with `useFloatingZIndex` so they stay above an open modal. Read once
   * at mount: Monaco cannot move the layer afterwards.
   */
  overflowWidgets?: "floating";
  /**
   * Completion items for this editor. All editors of a language share one
   * Monaco provider that dispatches by model, so N editors do not each offer
   * every other editor's items. Read on each request; a new function every
   * render is fine. The editor's language must already be registered.
   */
  completions?: MonacoCompletionSource;
  /** Characters that open the suggest widget for `completions`. */
  completionTriggerCharacters?: readonly string[];
  beforeMount?: (monaco: Monaco) => void;
  onMount?: (editor: editor.IStandaloneCodeEditor, monaco: Monaco) => void;
  onValidate?: (markers: editor.IMarker[]) => void;
};

export type MonacoSchemaEditorProps = Omit<MonacoEditorProps, "language" | "beforeMount" | "onMount" | "onValidate"> & {
  language: "json" | "yaml";
  schema: JsonSchemaObject;
  schemaUri: string;
  onValidationChange: (state: MonacoValidationState) => void;
};
