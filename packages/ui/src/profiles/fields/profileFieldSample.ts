import { useEffect, useState } from "react";
import type { ClickyDocument, ClickyNode } from "../../data/Clicky";
import { fetchJSON } from "../connections/connectionBrowserModel";
import { lookupSamplePath } from "../editor/samplePaths";
import { profileApiPath } from "../profileApi";
import type { ProfileColumn } from "../wizard/profileWizardModel";

/** The key the sampled value travels under in the mapping request, so the type
 *  column reads it through `source`. */
const SAMPLE_KEY = "value";

type MappingResponse = { document: ClickyDocument };

/** One data type's answer for the sampled value. */
export type TypeCellState =
  | { status: "pending" }
  | { status: "error"; message: string }
  | { status: "empty" }
  | { status: "ready"; document: ClickyDocument };

/** The first sampled value for the field, by output name and then by source. */
export function sampleFieldValue(
  rows: unknown[],
  field: ProfileColumn,
): { status: "found"; value: unknown } | { status: "none"; message: string } {
  if (rows.length === 0) {
    return { status: "none", message: "Run a sample to preview this field." };
  }
  const [value] = sampledValues(rows, field);
  if (value === undefined) {
    return {
      status: "none",
      message: `The sample has no value for ${field.name || "this field"}: ${explainMissingValue(rows, field)}`,
    };
  }
  return { status: "found", value };
}

/** Each sampled row's non-empty value for the field, by output name and then by
 *  source. A path is read the way the query engine resolves a column's source
 *  (lookupSamplePath): a literal key wins over splitting, so a dotted key inside
 *  an unwrapped object is reached as well as a nested document. */
export function sampledValues(rows: unknown[], field: ProfileColumn): unknown[] {
  const keys = [field.name, field.source].filter((key): key is string =>
    Boolean(key),
  );
  return rows.flatMap((row) => {
    for (const key of keys) {
      const found = lookupSamplePath(row, key);
      if (found.found && found.value !== null && found.value !== undefined && found.value !== "") {
        return [found.value];
      }
    }
    return [];
  });
}

const LISTED_KEYS = 8;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function isKeyValueList(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((entry) => isRecord(entry) && typeof entry.key === "string")
  );
}

function typeNoun(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "a list";
  return `a ${typeof value}`;
}

/** Why no sampled row has a value for the field, read from the path the profile
 *  actually uses (the source, else the output name): where the path stops and
 *  what is there instead. */
function explainMissingValue(rows: unknown[], field: ProfileColumn): string {
  const path = field.source || field.name;
  const count = rows.length;
  const present = rows.filter((row) => lookupSamplePath(row, path).found).length;
  if (present === count) {
    return `it is empty in ${count === 1 ? "the 1 sampled row" : `all ${count} sampled rows`}.`;
  }
  if (present > 0) {
    return `it is empty in the ${present} of ${count} sampled rows that carry ${path}, and absent from the rest.`;
  }
  const stop = deepestPrefix(rows, path);
  if (!stop) {
    return `the path ${path} matched nothing in ${count} sampled ${count === 1 ? "row" : "rows"}.`;
  }
  const { head, value } = stop;
  const rest = path.slice(head.length + 1);
  const cannotRead = `so ${rest} cannot be read from it`;
  if (isKeyValueList(value)) {
    return `${head} is a list of {key, value} entries, ${cannotRead}. Add an unwrap rule for ${head} (as key_values) to the provider options, then run the sample again.`;
  }
  if (typeof value === "string") {
    const kind = encodedKind(value);
    if (kind) {
      return `${head} holds JSON text, ${cannotRead}. Add an unwrap rule for ${head} (as ${kind}) to the provider options, then run the sample again.`;
    }
  }
  if (isRecord(value)) {
    const keys = Object.keys(value);
    if (keys.length === 0) return `${head} is an empty object.`;
    const listed = keys.slice(0, LISTED_KEYS).join(", ");
    const more = keys.length > LISTED_KEYS ? ` and ${keys.length - LISTED_KEYS} more` : "";
    return `${head} has no ${rest}. It has ${listed}${more}.`;
  }
  return `${head} is ${typeNoun(value)}, ${cannotRead}.`;
}

/** JSON text decoding to an object or a list: the unwrap rule that would read it. */
function encodedKind(text: string): "json" | "key_values" | undefined {
  try {
    const decoded: unknown = JSON.parse(text);
    if (isKeyValueList(decoded)) return "key_values";
    return typeof decoded === "object" && decoded !== null ? "json" : undefined;
  } catch {
    return undefined;
  }
}

/** The longest leading part of the path any row resolves, with what it holds. */
function deepestPrefix(
  rows: unknown[],
  path: string,
): { head: string; value: unknown } | undefined {
  let best: { head: string; value: unknown } | undefined;
  for (const row of rows) {
    for (let dot = path.lastIndexOf("."); dot > 0; dot = path.lastIndexOf(".", dot - 1)) {
      const head = path.slice(0, dot);
      if (best && head.length <= best.head.length) break;
      const found = lookupSamplePath(row, head);
      if (found.found) {
        best = { head, value: found.value };
        break;
      }
    }
  }
  return best;
}

/** The sampled value as one data type, rendered by the mapping endpoint. */
export function useTypeCell({
  type,
  value,
  format,
  unit,
}: {
  type: string;
  value: unknown;
  format?: string | undefined;
  unit?: string | undefined;
}): TypeCellState {
  const [state, setState] = useState<TypeCellState>({ status: "pending" });
  const body = JSON.stringify({
    profile: {
      columns: [
        {
          name: type,
          source: SAMPLE_KEY,
          type,
          ...(format ? { format } : {}),
          ...(unit ? { unit } : {}),
        },
      ],
    },
    rows: [{ [SAMPLE_KEY]: value }],
  });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: "pending" });
    const timer = setTimeout(() => {
      fetchJSON<MappingResponse>(profileApiPath("profile/sample/mapping"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: controller.signal,
      }).then(
        (result) => {
          if (controller.signal.aborted) return;
          try {
            const document = cellDocument(result.document);
            setState(
              isEmptyNode(document.node.rows?.[0]?.cells[type])
                ? { status: "empty" }
                : { status: "ready", document },
            );
          } catch (error) {
            setState({
              status: "error",
              message: error instanceof Error ? error.message : String(error),
            });
          }
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          setState({
            status: "error",
            message: error instanceof Error ? error.message : String(error),
          });
        },
      );
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [body, type]);

  return state;
}

/** A text node with no text anywhere in it: what the server returns when the
 *  value has nothing to show as that type. */
function isEmptyNode(node: ClickyNode | undefined): boolean {
  if (!node) return true;
  return (
    node.kind === "text" &&
    !node.text &&
    !node.plain &&
    (node.children ?? []).every(isEmptyNode)
  );
}

/** The mapping response's one-cell table, still drawn by the table that would
 *  draw it. The option names the type, so the header is left unlabelled and
 *  unsortable rather than naming it a second time. */
function cellDocument(document: ClickyDocument): ClickyDocument {
  const table: ClickyNode = document.node;
  const column = table.columns?.[0];
  if (table.kind !== "table" || !column || table.rows?.length !== 1) {
    throw new Error("the mapping preview did not return a one-cell table");
  }
  return {
    ...document,
    node: { ...table, columns: [{ ...column, label: "", sortable: false }] },
  };
}
