import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { METRICS } from "../fixtures/classes";
import { GcSummary } from "./GcSummary";

describe("GcSummary", () => {
  it("shows each collector's count and accumulated time", () => {
    render(<GcSummary collectors={METRICS.garbageCollectors} />);
    expect(screen.getByText("G1 Young Generation")).toBeInTheDocument();
    expect(screen.getByText("1842 · 21.3 s")).toBeInTheDocument();
    expect(screen.getByText("2 · 3.5 s")).toBeInTheDocument();
  });

  it.each([
    ["both unknown", { collectionCount: null, collectionTime: null }, "Unavailable"],
    ["only the count unknown", { collectionCount: null, collectionTime: 3_480 }, "Unavailable · 3.5 s"],
    ["only the time unknown", { collectionCount: 7, collectionTime: null }, "7 · Unavailable"],
    ["zero is a reading, not unknown", { collectionCount: 0, collectionTime: 0 }, "0 · 0 ms"],
  ])("marks an unknown reading as Unavailable: %s", (_case, reading, tile) => {
    render(<GcSummary collectors={[{ name: "ZGC Cycles", ...reading }]} />);
    expect(screen.getByText(tile)).toBeInTheDocument();
    expect(screen.queryByText(/-1/)).toBeNull();
  });

  it("says when no collectors are reported", () => {
    render(<GcSummary collectors={[]} />);
    expect(screen.getByText("No garbage collectors reported.")).toBeInTheDocument();
  });
});
