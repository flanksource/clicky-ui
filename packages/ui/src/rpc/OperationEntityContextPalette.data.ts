import type { ClickyRow } from "../data/Clicky";
import { findFirstTable, documentOf } from "./executionPages";
import { packParameterValues } from "./formMetadata";
import type { OpenAPIParameter, ResolvedOperation } from "./types";
import type { OperationsApiClient } from "./useOperations";

// Rows come back as a clicky document (`application/json+clicky`), the same
// shape the catalog and the picker dialog read; a plain JSON list has no cells
// to label an attachable row from.
const CLICKY_HEADERS = { Accept: "application/json+clicky" };

/** The list parameter the server searches on, when it declares one. */
export function searchParameter(
  listOperation: ResolvedOperation,
): OpenAPIParameter | undefined {
  return listOperation.operation.parameters?.find(
    (parameter) => parameter["x-clicky"]?.role === "search",
  );
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Runs a surface's list operation and returns the rows of its first table.
 * `search` is sent only when the operation has a search parameter; anything
 * unexpected (a failed command, a response with no table) throws.
 */
export async function fetchSurfaceRows(
  client: OperationsApiClient,
  listOperation: ResolvedOperation,
  search: string,
): Promise<ClickyRow[]> {
  const parameter = searchParameter(listOperation);
  const params =
    parameter && search
      ? packParameterValues(
          { [parameter.name]: search },
          listOperation.operation.parameters ?? [],
        )
      : {};
  const { path, method } = listOperation;
  const response = await client.executeCommand(path, method, params, CLICKY_HEADERS);
  if (response.success === false) {
    throw new Error(
      response.error ||
        response.message ||
        response.stderr ||
        `${method.toUpperCase()} ${path} failed with exit code ${response.exit_code}`,
    );
  }
  const document = documentOf(response);
  if (!document) {
    throw new Error(`${method.toUpperCase()} ${path} returned no clicky document`);
  }
  const table = findFirstTable(document.node);
  if (!table) {
    throw new Error(`${method.toUpperCase()} ${path} returned no table of rows`);
  }
  return table.rows ?? [];
}
