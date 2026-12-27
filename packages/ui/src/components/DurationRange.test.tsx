import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DurationRange, type DurationRangeProps } from "./DurationRange";
import { formatDurationExpr, parseDuration, parseDurationExpr } from "./duration-expr";

describe("duration expressions", () => {
  it("rejects an invalid suffix after a long numeric component", () => {
    expect(parseDuration("1m" + "0".repeat(10000) + "x")).toBeUndefined();
  });

  it.each([
    [">=100ms", ">=100ms"],
    ["<5s, >100", ">100ms,<5s"],
    [">= 1m30s", ">=90s"],
    ["", ""],
  ])("reads %j as %j", (text, normal) => {
    expect(formatDurationExpr(parseDurationExpr(text)!)).toBe(normal);
  });

  it.each(["100ms", ">=soon", ">=1s,>=2s", ">=5s,<=1s", ">=1d"])("refuses %j", (text) => {
    expect(parseDurationExpr(text)).toBeUndefined();
  });

  it("reads microseconds under either name, and a bare number in the unit given", () => {
    expect([parseDuration("5µs"), parseDuration("5", "s"), parseDuration("5 parsecs")]).toEqual([
      { amount: "5", unit: "us" },
      { amount: "5", unit: "s" },
      undefined,
    ]);
  });
});

describe("DurationRange", () => {
  const open = (props: Partial<DurationRangeProps>) => {
    const onApply = vi.fn();
    render(<DurationRange onApply={onApply} label="Latency" {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Latency filter" }));
    return onApply;
  };
  const type = (name: string, value: string) => fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

  it("applies one duration in fixed mode, picked or typed", () => {
    const onApply = open({ mode: "fixed", value: "5m" });
    expect(screen.getByRole("button", { name: "Latency 5m" })).toHaveAttribute("aria-pressed", "true");
    click("Latency 15m");
    expect(screen.queryByRole("dialog")).toBeNull();
    click("Latency filter");
    type("Latency", "1m30s");
    click("Apply");
    expect(onApply.mock.calls).toEqual([["15m"], ["90s"]]);
  });

  it("applies bounds in expr mode, inclusive unless an operator is typed", () => {
    const onApply = open({ mode: "expr" });
    type("Latency minimum", "100");
    type("Latency maximum", "<5s");
    fireEvent.keyDown(screen.getByRole("textbox", { name: "Latency maximum" }), { key: "Enter" });
    expect(onApply).toHaveBeenCalledExactlyOnceWith(">=100ms,<5s");
  });

  it("keeps the other bound of a quick pick unless nothing could match both", () => {
    const onApply = open({ value: ">=1s,<=10s" });
    click("Latency at least 2s");
    click("Latency filter");
    click("Latency at least 30s");
    click("Latency filter");
    click("Latency at least 1s");
    expect(onApply.mock.calls).toEqual([[">=2s,<=10s"], [">=30s"], ["<=10s"]]);
  });

  it("says what is wrong instead of applying a value it cannot read", () => {
    const onApply = open({ mode: "expr" });
    type("Latency minimum", "10s");
    type("Latency maximum", "1s");
    click("Apply");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter durations such as 500ms");
    expect(onApply).not.toHaveBeenCalled();
  });

  it("clears", () => {
    const onApply = open({ mode: "fixed", value: "5m" });
    click("Clear");
    expect(onApply).toHaveBeenCalledExactlyOnceWith("");
  });
});
