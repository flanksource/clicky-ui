import { expect, it } from "vitest";
import { buildDownloadUrl, exportScopeOptions } from "./clicky-download";
it("exports a contiguous loaded prefix across pages with the visible snapshot and filters", () => {
  const recorded = { loaded: 720, through: 1300 };
  const url = new URL(
    buildDownloadUrl(
      "/events?filter.sql=join&sort=timestamp&cursor=older&limit=100",
      "csv",
      "events",
      "page",
      recorded,
    ),
    "http://localhost",
  );
  expect(Object.fromEntries(url.searchParams)).toMatchObject({
    "filter.sql": "join",
    sort: "timestamp",
    scope: "all",
    exportLimit: "720",
    toSeq: "1300",
  });
  expect(url.searchParams.has("cursor")).toBe(false);
  expect(url.searchParams.has("limit")).toBe(false);
  expect(
    exportScopeOptions({ scopes: ["page", "all"], recorded }).map(
      (x) => x.label,
    ),
  ).toEqual(["Loaded rows (720)", "All matching"]);
});

it("names what the rows are in the export ranges", () => {
  const pagination = { page: 0, pageSize: 100, total: 2647, onPageSizeChange: () => {} };
  const labels = (rowNoun?: string) =>
    exportScopeOptions({ scopes: ["page", "all"], ...(rowNoun ? { rowNoun } : {}) }, pagination).map((x) => x.label);
  expect(labels()).toEqual(["Current page", "All 2,647 rows"]);
  expect(labels("spans")).toEqual(["Current page of spans", "All 2,647 spans"]);
});
