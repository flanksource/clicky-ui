import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataTable, type DataTableColumn } from "./DataTable";
import { ThemeProvider } from "../hooks/theme-provider";
import { useTheme, type Theme } from "../hooks/use-theme";

type Row = { name: string };

const columns: DataTableColumn<Row>[] = [{ key: "name", label: "Name" }];
const data: Row[] = [{ name: "alpha" }];

function ThemeToggle({ to }: { to: Theme }) {
  const { setTheme } = useTheme();
  return (
    <button type="button" onClick={() => setTheme(to)}>
      switch to {to}
    </button>
  );
}

function tableThemeRoot(): HTMLElement {
  const root = screen.getByRole("table").closest<HTMLElement>("[data-theme]");
  if (!root) throw new Error("DataTable rendered no [data-theme] root");
  return root;
}

describe("DataTable theme", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
  });

  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
    vi.restoreAllMocks();
  });

  it("follows the ThemeProvider when no theme prop is given, including toggles after mount", () => {
    render(
      <ThemeProvider defaultTheme="light">
        <ThemeToggle to="dark" />
        <DataTable data={data} columns={columns} />
      </ThemeProvider>,
    );
    expect(tableThemeRoot()).toHaveAttribute("data-theme", "light");

    fireEvent.click(screen.getByRole("button", { name: "switch to dark" }));

    expect(tableThemeRoot()).toHaveAttribute("data-theme", "dark");
  });

  it("derives the theme from the prop instead of copying it once", () => {
    const { rerender } = render(
      <DataTable data={data} columns={columns} theme="dark" />,
    );
    expect(tableThemeRoot()).toHaveAttribute("data-theme", "dark");

    rerender(<DataTable data={data} columns={columns} theme="light" />);

    expect(tableThemeRoot()).toHaveAttribute("data-theme", "light");
  });

  it("lets an explicit theme prop win over the ThemeProvider", () => {
    render(
      <ThemeProvider defaultTheme="light">
        <ThemeToggle to="dark" />
        <DataTable data={data} columns={columns} theme="light" />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "switch to dark" }));

    expect(tableThemeRoot()).toHaveAttribute("data-theme", "light");
  });
});
