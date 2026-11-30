import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ExecutionDetail } from "./ExecutionDetail";
import type { ExecutionDetail as ExecutionDetailPayload, ExecutionSummary } from "./types";

afterEach(cleanup);

const record: ExecutionSummary = {
  id: "run-1",
  sequence: 1,
  source: { surface: "profile: example" },
  startedAt: "2026-11-30T06:40:08Z",
  durationMs: 161,
  rows: 100,
  level: "trace2",
  counts: { operations: 1, harEntries: 0, harDropped: 0, logLines: 0, logDropped: 0, probes: 0, inspections: 0 },
};

function detailFor(query: string): ExecutionDetailPayload {
  return { summary: record, operations: [{ provider: "example", request: { query } }] };
}

describe("ExecutionDetail", () => {
  it("shows a JSON query (a search DSL body) as a JSON tree, not as SQL", () => {
    const query = JSON.stringify({ from: 100, query: { match_all: {} } });
    render(<ExecutionDetail record={record} detail={detailFor(query)} />);
    expect(screen.queryByText("sql")).toBeNull();
    expect(screen.getByText("match_all")).toBeInTheDocument();
    expect(screen.queryByText(query)).toBeNull();
  });

  it("keeps an SQL statement in an SQL code block", () => {
    const query = "SELECT id FROM orders WHERE status = $1";
    render(<ExecutionDetail record={record} detail={detailFor(query)} />);
    expect(screen.getByText("sql")).toBeInTheDocument();
  });
});
