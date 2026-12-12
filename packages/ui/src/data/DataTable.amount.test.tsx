import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DataTable, type DataTableColumn } from "./DataTable";
import type { MoneyFormatter } from "./cells/Money";

type Row = { account: string; balance: number | string | null; ccy: string };

const format: MoneyFormatter = (magnitude, currency) =>
  `${currency ?? ""}${magnitude.toFixed(2)}`;

const data: Row[] = [
  { account: "Cash", balance: 1500, ccy: "$" },
  { account: "Loan", balance: -250.5, ccy: "£" },
  { account: "Prepaid", balance: null, ccy: "$" },
];

function columns(
  overrides: Partial<DataTableColumn<Row>> = {},
): DataTableColumn<Row>[] {
  return [
    { key: "account", label: "Account" },
    {
      key: "balance",
      label: "Balance",
      kind: "amount",
      amount: { format, currency: (row) => row.ccy },
      ...overrides,
    },
  ];
}

function balanceCells(): HTMLElement[] {
  return screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell")[1]!);
}

describe("DataTable kind: amount", () => {
  it("right-aligns, uses tabular-nums and never wraps", () => {
    render(<DataTable data={data} columns={columns()} />);

    const [cash] = balanceCells();
    expect(cash).toHaveClass("text-right", "tabular-nums");
    expect(within(cash!).getByTestId("money")).toHaveClass("whitespace-nowrap");
    expect(screen.getByRole("columnheader", { name: /Balance/ })).toHaveClass(
      "text-right",
    );
  });

  it("formats through the app formatter with the per-row currency and the minus convention by default", () => {
    render(<DataTable data={data} columns={columns()} />);

    expect(balanceCells().map((cell) => cell.textContent)).toEqual([
      "$1500.00",
      "-£250.50",
      "—",
    ]);
  });

  it("applies the parentheses convention and the negative token", () => {
    render(
      <DataTable
        data={data}
        columns={columns({
          amount: { format, sign: "parentheses", currency: (row) => row.ccy },
        })}
      />,
    );

    const loan = balanceCells()[1]!;
    expect(loan).toHaveTextContent("(£250.50)");
    expect(within(loan).getByTestId("money")).toHaveClass("text-negative");
  });

  it("shows the explicit placeholder for empty values", () => {
    render(
      <DataTable
        data={data}
        columns={columns({
          amount: { format, placeholder: "n/a", currency: "$" },
        })}
      />,
    );

    expect(balanceCells()[2]).toHaveTextContent("n/a");
  });

  it("sorts by numeric value, including decimal strings", () => {
    const rows: Row[] = [
      { account: "A", balance: "100.00", ccy: "$" },
      { account: "B", balance: "-5.00", ccy: "$" },
      { account: "C", balance: "20.50", ccy: "$" },
    ];
    render(<DataTable data={rows} columns={columns({ sortable: true })} />);

    fireEvent.click(screen.getByRole("button", { name: /Balance/ }));

    expect(balanceCells().map((cell) => cell.textContent)).toEqual([
      "-$5.00",
      "$20.50",
      "$100.00",
    ]);
  });

  it("keeps an explicit align override", () => {
    render(<DataTable data={data} columns={columns({ align: "left" })} />);

    expect(balanceCells()[0]).toHaveClass("text-left");
  });

  it("fails loudly when the column declares no amount options", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken: DataTableColumn<Row>[] = [
      { key: "balance", label: "Balance", kind: "amount" },
    ];

    expect(() => render(<DataTable data={data} columns={broken} />)).toThrow(
      /amount/,
    );
    spy.mockRestore();
  });
});

describe("right-aligned columns", () => {
  it("get tabular-nums automatically, header and cells", () => {
    render(
      <DataTable
        data={[{ n: 12 }, { n: 7 }]}
        columns={[{ key: "n", label: "Count", align: "right" }]}
      />,
    );

    expect(screen.getByRole("columnheader", { name: /Count/ })).toHaveClass(
      "text-right",
      "tabular-nums",
    );
    expect(screen.getAllByRole("cell")[0]).toHaveClass(
      "text-right",
      "tabular-nums",
    );
  });

  it("leave left-aligned columns on proportional figures", () => {
    render(
      <DataTable
        data={[{ n: 12 }]}
        columns={[{ key: "n", label: "Count" }]}
      />,
    );

    expect(screen.getAllByRole("cell")[0]).not.toHaveClass("tabular-nums");
  });
});
