import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ReportShell, type ReportTab } from "./ReportShell";

function Counter({ name }: { name: string }) {
  const [n, setN] = useState(0);
  return (
    <button type="button" onClick={() => setN(n + 1)}>
      {name} {n}
    </button>
  );
}

const tabs: ReportTab[] = [
  { id: "specs", label: "Specs", content: <Counter name="specs" /> },
  { id: "tests", label: <em>Tests</em>, content: <Counter name="tests" /> },
];

describe("ReportShell", () => {
  it("renders one tab per entry and marks the active one", () => {
    render(<ReportShell tabs={tabs} active="tests" onSelect={() => {}} />);
    expect(screen.getByRole("tab", { name: "Tests" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Specs" })).toHaveAttribute("aria-selected", "false");
  });

  it("shows only the active panel but keeps inactive panels mounted", () => {
    const { rerender } = render(<ReportShell tabs={tabs} active="specs" onSelect={() => {}} />);
    fireEvent.click(screen.getByText("specs 0", { selector: "button" }));
    expect(screen.getByText("specs 1")).toBeVisible();
    expect(screen.getByText("tests 0")).not.toBeVisible();

    rerender(<ReportShell tabs={tabs} active="tests" onSelect={() => {}} />);
    expect(screen.getByText("tests 0")).toBeVisible();
    expect(screen.getByText("specs 1")).not.toBeVisible();

    rerender(<ReportShell tabs={tabs} active="specs" onSelect={() => {}} />);
    expect(screen.getByText("specs 1")).toBeVisible();
  });

  it("pairs tabs with panels through aria attributes", () => {
    render(<ReportShell tabs={tabs} active="specs" onSelect={() => {}} />);
    const tab = screen.getByRole("tab", { name: "Specs" });
    const panel = document.getElementById(tab.getAttribute("aria-controls")!)!;
    expect(panel).toHaveAttribute("role", "tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", tab.id);
  });

  it("calls onSelect with the clicked tab id", () => {
    const onSelect = vi.fn();
    render(<ReportShell tabs={tabs} active="specs" onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("tab", { name: "Tests" }));
    expect(onSelect).toHaveBeenCalledWith("tests");
  });

  it("renders the actions slot and className", () => {
    const { container } = render(
      <ReportShell
        tabs={tabs}
        active="specs"
        onSelect={() => {}}
        actions={<button type="button">Print</button>}
        className="my-report"
      />,
    );
    expect(screen.getByRole("button", { name: "Print" })).toBeInTheDocument();
    expect(container.querySelector(".my-report")).not.toBeNull();
  });

  it("hides chrome when printing and prints only the active panel", () => {
    render(<ReportShell tabs={tabs} active="specs" onSelect={() => {}} actions={<span>act</span>} />);
    expect(screen.getByRole("tablist").closest("nav")!.className).toMatch(/print:hidden/);
    expect(document.querySelector('[role="tabpanel"][hidden]')).not.toBeNull();
  });

  it("throws when active matches no tab, or tabs are empty or duplicated", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<ReportShell tabs={tabs} active="nope" onSelect={() => {}} />)).toThrow(/nope/);
    expect(() => render(<ReportShell tabs={[]} active="x" onSelect={() => {}} />)).toThrow(/at least one tab/);
    expect(() => render(<ReportShell tabs={[tabs[0]!, tabs[0]!]} active="specs" onSelect={() => {}} />)).toThrow(
      /duplicate/i,
    );
    quiet.mockRestore();
  });
});
