import { expect, it } from "vitest";
import { carriedTimeRange } from "./carriedTimeRange";
import type { ResolvedOperation } from "./types";

const list = (surface: string, from?: string, to?: string) =>
  ({
    path: `/${surface}`,
    method: "get",
    operation: {
      responses: {},
      "x-clicky": { surface, verb: "list", scope: "collection" },
      parameters: [
        ...(from ? [{ name: from, in: "query", "x-clicky": { role: "time-from" } }] : []),
        ...(to ? [{ name: to, in: "query", "x-clicky": { role: "time-to" } }] : []),
      ],
    },
  }) as unknown as ResolvedOperation;

const operations = [list("logs", "from", "to"), list("traces", "since", "until"), list("connection")];

it("carries the chosen window under the other surface's own parameter names, and nothing else", () => {
  const search = "?from=now-6h&to=now&filter.level=ERROR";
  expect(carriedTimeRange(operations, { from: "logs", to: "traces", search })).toBe("?since=now-6h&until=now");
  expect(carriedTimeRange(operations, { from: "logs", to: "connection", search })).toBe("");
  expect(carriedTimeRange(operations, { from: "logs", to: "traces", search: "?filter.level=ERROR" })).toBe("");
  expect(carriedTimeRange(operations, { from: undefined, to: "traces", search })).toBe("");
});
