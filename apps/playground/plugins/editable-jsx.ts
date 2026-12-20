import ts from "typescript";

import { isSvgEditableTag, type SvgEditableTag } from "../src/visual-edit/svg-schemas";
import { EDITABLE_SOURCE_ATTRIBUTE } from "@flanksource/page-runtime/markers";

export {
  EDITABLE_SOURCE_ATTRIBUTE,
  formatEditableSource,
  parseEditableSource,
  type EditableSourceMarker,
} from "@flanksource/page-runtime/markers";

export const EDITABLE_COMPONENTS = ["BoxNode", "ContainerNode", "BrandBox", "BrandContainer", "Tile", "Zone"] as const;
export type EditableComponent = (typeof EDITABLE_COMPONENTS)[number];

export type EditableOpening = {
  /** The facet component the tag resolves to (whatever it is renamed to locally), or the intrinsic SVG tag. */
  tag: EditableComponent | SvgEditableTag;
  ordinal: number;
  line: number;
  column: number;
  /** Offset of the opening tag's `<`. */
  start: number;
  /** Offset just after the last attribute (or tag name): inserting here wins over every spread. */
  insertAt: number;
};

export type EditableOpeningNode = EditableOpening & {
  node: ts.JsxOpeningElement | ts.JsxSelfClosingElement;
};

const FACET_MODULE = /^@flanksource\/facet(\/.*)?$/;

function isEditableComponent(name: string): name is EditableComponent {
  return (EDITABLE_COMPONENTS as readonly string[]).includes(name);
}

export function parseTsx(sourceText: string, fileName: string): ts.SourceFile {
  return ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

/** Facet components that read their children's element types, so wrapping a child breaks them. */
const STRUCTURAL_PARENTS = new Set(["DiagreDiagram"]);

function facetBindings(sourceFile: ts.SourceFile) {
  const named = new Map<string, EditableComponent>();
  const structural = new Set<string>();
  const namespaces = new Set<string>();
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    if (!FACET_MODULE.test(statement.moduleSpecifier.text)) continue;
    const clause = statement.importClause;
    if (!clause || clause.isTypeOnly || !clause.namedBindings) continue;
    if (ts.isNamespaceImport(clause.namedBindings)) {
      namespaces.add(clause.namedBindings.name.text);
      continue;
    }
    for (const element of clause.namedBindings.elements) {
      const imported = (element.propertyName ?? element.name).text;
      if (element.isTypeOnly) continue;
      if (isEditableComponent(imported)) named.set(element.name.text, imported);
      if (STRUCTURAL_PARENTS.has(imported)) structural.add(element.name.text);
    }
  }
  return { named, structural, namespaces };
}

/** Whether a JSX element sits, at any depth, inside a facet component that reads its children's element types. */
export function structuralChildTest(sourceFile: ts.SourceFile): (node: ts.Node) => boolean {
  const { structural, namespaces } = facetBindings(sourceFile);
  const isStructural = (name: ts.JsxTagNameExpression) =>
    ts.isIdentifier(name)
      ? structural.has(name.text)
      : ts.isPropertyAccessExpression(name) && ts.isIdentifier(name.expression) && namespaces.has(name.expression.text) && STRUCTURAL_PARENTS.has(name.name.text);
  return (node) => {
    for (let parent = node.parent; parent; parent = parent.parent) {
      if (ts.isJsxElement(parent) && parent !== node && isStructural(parent.openingElement.tagName)) return true;
    }
    return false;
  };
}

/**
 * Every editable opening in source order, with the AST node for callers that edit it: facet
 * components and intrinsic SVG shapes share one ordinal sequence, which the compile-time
 * injector and the write-back server both derive from this function.
 */
export function editableOpeningNodes(sourceFile: ts.SourceFile): EditableOpeningNode[] {
  const { named, namespaces } = facetBindings(sourceFile);
  const found: EditableOpeningNode[] = [];

  const resolveTag = (name: ts.JsxTagNameExpression): EditableComponent | SvgEditableTag | undefined => {
    if (ts.isIdentifier(name)) return isSvgEditableTag(name.text) ? name.text : named.get(name.text);
    if (ts.isPropertyAccessExpression(name) && ts.isIdentifier(name.expression) && ts.isIdentifier(name.name)) {
      return namespaces.has(name.expression.text) && isEditableComponent(name.name.text) ? name.name.text : undefined;
    }
    return undefined;
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = resolveTag(node.tagName);
      if (tag) {
        const start = node.getStart(sourceFile);
        const { line, character } = sourceFile.getLineAndCharacterOfPosition(start);
        if (node.attributes.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText(sourceFile) === EDITABLE_SOURCE_ATTRIBUTE)) {
          throw new Error(
            `${sourceFile.fileName}:${line + 1}:${character + 1} already authors ${EDITABLE_SOURCE_ATTRIBUTE}; it is injected at compile time, remove it`,
          );
        }
        const insertAt = node.attributes.properties.length > 0 ? node.attributes.end : (node.typeArguments?.end ?? node.tagName.end);
        found.push({ tag, ordinal: found.length, line: line + 1, column: character + 1, start, insertAt, node });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

export function editableOpenings(sourceText: string, fileName: string): EditableOpening[] {
  return editableOpeningNodes(parseTsx(sourceText, fileName)).map(({ node: _node, ...opening }) => opening);
}
