import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ExecutionSummary } from "../types";
import { QueriesTab } from "./QueriesTab";

const record = (id: string, durationMs: number): ExecutionSummary => ({
  id,
  sequence: 1,
  source: { surface: "sample" },
  startedAt: "2026-08-23T10:00:00Z",
  durationMs,
  rows: 1,
  level: "debug",
  operations: [],
  counts: {
    operations: 1,
    harEntries: 0,
    harDropped: 0,
    logLines: 0,
    logDropped: 0,
    probes: 0,
    inspections: 0,
  },
});

describe("QueriesTab", () => {
  it.each([
    [12.34, "12 ms"],
    [4610.3, "4.6 s"],
    [125_000, "2.1 min"],
  ])("shows a %s ms request as %s", (durationMs, shown) => {
    render(<QueriesTab records={[record("run", durationMs)]} />);

    expect(screen.getByRole("cell", { name: shown })).toBeInTheDocument();
  });
});
