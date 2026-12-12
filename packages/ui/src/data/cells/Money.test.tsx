import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Money, type MoneyFormatter } from "./Money";

// The formatter is app-supplied; this one stands in for an Intl-backed host
// formatter and records what Money handed it.
const formatUsd: MoneyFormatter = (magnitude, currency) =>
  `${currency ?? ""}${magnitude.toFixed(2)}`;

describe("Money", () => {
  it.each([
    { sign: "minus" as const, value: -1234.5, text: "-USD1234.50" },
    { sign: "minus" as const, value: 1234.5, text: "USD1234.50" },
    { sign: "parentheses" as const, value: -1234.5, text: "(USD1234.50)" },
    { sign: "parentheses" as const, value: 1234.5, text: "USD1234.50" },
    { sign: "drcr" as const, value: -1234.5, text: "USD1234.50 Cr" },
    { sign: "drcr" as const, value: 1234.5, text: "USD1234.50 Dr" },
    { sign: "drcr" as const, value: 0, text: "USD0.00 Dr" },
  ])("renders $value with the $sign convention as $text", ({ sign, value, text }) => {
    render(<Money value={value} currency="USD" format={formatUsd} sign={sign} />);
    expect(screen.getByTestId("money")).toHaveTextContent(text);
  });

  it("defaults to the minus convention", () => {
    render(<Money value={-5} format={formatUsd} />);
    expect(screen.getByTestId("money")).toHaveTextContent("-5.00");
  });

  it("hands the formatter the magnitude and the currency, never the sign", () => {
    const format = vi.fn<MoneyFormatter>(() => "x");
    render(<Money value={-42} currency="EUR" format={format} sign="parentheses" />);
    expect(format).toHaveBeenCalledExactlyOnceWith(42, "EUR");
  });

  it("accepts the decimal strings APIs return", () => {
    render(<Money value="-12.30" format={formatUsd} sign="parentheses" />);
    expect(screen.getByTestId("money")).toHaveTextContent("(12.30)");
  });

  it("is right-aligned friendly: tabular-nums and nowrap", () => {
    render(<Money value={1} format={formatUsd} />);
    expect(screen.getByTestId("money")).toHaveClass("tabular-nums", "whitespace-nowrap");
  });

  it("colours negative amounts with the negative token and never the destructive one", () => {
    render(
      <>
        <Money value={-1} format={formatUsd} />
        <Money value={1} format={formatUsd} />
      </>,
    );
    const [negative, positive] = screen.getAllByTestId("money");
    expect(negative).toHaveClass("text-negative");
    expect(negative).not.toHaveClass("text-destructive");
    expect(positive).not.toHaveClass("text-negative");
  });

  it.each([null, undefined])("renders the placeholder for %s without calling the formatter", (value) => {
    const format = vi.fn<MoneyFormatter>(() => "x");
    render(<Money value={value} format={format} placeholder="n/a" />);
    expect(screen.getByTestId("money")).toHaveTextContent("n/a");
    expect(format).not.toHaveBeenCalled();
  });

  it("uses an em dash placeholder by default", () => {
    render(<Money value={null} format={formatUsd} />);
    expect(screen.getByTestId("money")).toHaveTextContent("—");
  });

  it.each(["", "abc", Number.NaN, Number.POSITIVE_INFINITY])(
    "throws for the non-numeric value %j instead of rendering a guess",
    (value) => {
      const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
      expect(() => render(<Money value={value} format={formatUsd} />)).toThrow(
        /Money/,
      );
      spy.mockRestore();
    },
  );
});
