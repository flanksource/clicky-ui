import type { LanguageId } from "../lang/index.ts";
import {
  UiBraces,
  UiCode2,
  UiFileCode,
  UiFileJson,
  UiFileText,
  UiFunction,
} from "../../icons";
import type { StaticIconComponent } from "../../data/Icon";
import type { Monaco } from "@monaco-editor/react";
import type { EvalRequest, EvalResponse } from "./api.ts";

/** The evaluators the packaged Go server runs. */
export type BuiltinEvalLanguage = "cel" | "gotemplate" | "jsonpath" | "javascript";

/**
 * Which evaluator runs a request: one of the packaged ones, or any name the
 * host's `PlaygroundLanguage.evaluate` (or its server) understands. The
 * intersection keeps the built-in names as editor suggestions.
 */
export type EvalLanguage = BuiltinEvalLanguage | (string & Record<never, never>);

/** One entry in the playground's language rail. */
export interface PlaygroundLanguage {
  id: string;
  label: string;
  icon: StaticIconComponent;
  /** Rail section this language belongs to; the built-ins use "Expressions" and "Templates". */
  section: string;
  /**
   * Monaco language for the source editor: one of the packaged ones, or a
   * language the host registers in `registerEditorLanguage`.
   */
  editorLanguage: LanguageId | "javascript" | (string & Record<never, never>);
  /** Which evaluator should run it: the Go server's name for it, or the host's. */
  evalLanguage: EvalLanguage;
  /**
   * Evaluates this language in the host instead of on the Go server. Wins over
   * the playground-wide `evaluate` prop, so one playground can offer packaged
   * languages and the host's own side by side.
   */
  evaluate?: (request: EvalRequest, signal: AbortSignal) => Promise<EvalResponse>;
  /**
   * Registers `editorLanguage` (tokenizer, configuration, completion) with
   * Monaco. Called with the Monaco instance before the editors mount, and again
   * for a language that joins the offered list later; at most once per
   * language object and Monaco instance, so a host need not guard against
   * repeats.
   */
  registerEditorLanguage?: (monaco: Monaco) => void;
  /**
   * Monaco themes for the editors under this language, by clicky-ui theme.
   * Defaults to the gomplate themes, which the playground defines itself; a host
   * that gives its own must define them in `registerEditorLanguage`.
   */
  themes?: { light: string; dark: string };
  description: string;
  /**
   * Which half of the catalogue the Functions tab browses, if either. JSONPath
   * and JavaScript have no generated catalogue, so they get no tab rather than
   * an empty one.
   */
  catalogue?: "cel" | "gotemplate";
  /**
   * Rows the expression editor opens at, before the reader drags the divider.
   *
   * An expression is a line or two, so five rows leaves the input document the
   * rest of the pane. A template is a whole document, and starting it at five
   * rows would hide most of what is being written.
   */
  editorRows: number;
}

/** Default rows for a language whose source is an expression. */
const EXPRESSION_ROWS = 5;

/** Default rows for a language whose source is a document. */
const TEMPLATE_ROWS = 14;

export const LANGUAGES: PlaygroundLanguage[] = [
  {
    id: "cel",
    label: "CEL",
    icon: UiFunction,
    section: "Expressions",
    editorLanguage: "cel",
    evalLanguage: "cel",
    catalogue: "cel",
    description:
      "Common Expression Language, with gomplate's k8s, aws and math helpers",
    editorRows: EXPRESSION_ROWS,
  },
  {
    id: "jsonpath",
    label: "JSONPath",
    icon: UiBraces,
    section: "Expressions",
    editorLanguage: "jsonpath",
    evalLanguage: "jsonpath",
    description: "JSONPath, as evaluated by ojg",
    editorRows: EXPRESSION_ROWS,
  },
  {
    id: "javascript",
    label: "JavaScript",
    icon: UiCode2,
    section: "Expressions",
    editorLanguage: "javascript",
    evalLanguage: "javascript",
    description: "JavaScript, as evaluated by otto",
    editorRows: EXPRESSION_ROWS,
  },
  {
    id: "gomplate",
    label: "Go template",
    icon: UiFileCode,
    section: "Templates",
    editorLanguage: "gomplate",
    evalLanguage: "gotemplate",
    catalogue: "gotemplate",
    description: "Go text/template with gomplate's function library",
    editorRows: TEMPLATE_ROWS,
  },
  {
    id: "yaml-gomplate",
    label: "YAML + template",
    icon: UiFileText,
    section: "Templates",
    editorLanguage: "yaml-gomplate",
    evalLanguage: "gotemplate",
    catalogue: "gotemplate",
    description:
      "YAML with templates embedded in it, as real configuration is written",
    editorRows: TEMPLATE_ROWS,
  },
  {
    id: "json-gomplate",
    label: "JSON + template",
    icon: UiFileJson,
    section: "Templates",
    editorLanguage: "json-gomplate",
    evalLanguage: "gotemplate",
    catalogue: "gotemplate",
    description: "JSON with templates embedded in it",
    editorRows: TEMPLATE_ROWS,
  },
];

/** Rail section order for the built-in languages. */
export const SECTIONS = ["Expressions", "Templates"] as const;

/**
 * Resolves a language id against the offered list.
 *
 * Falls back to the first offered language rather than throwing: the id can
 * come from a URL an author edited or a bookmark from before a host narrowed
 * the list, and losing the page to an exception is the worse outcome.
 */
export function languageById(
  id: string,
  offered: PlaygroundLanguage[] = LANGUAGES,
): PlaygroundLanguage {
  const found = offered.find((language) => language.id === id);
  if (found) return found;

  const [first] = offered;
  if (!first) throw new Error("no playground languages were offered");
  return first;
}
