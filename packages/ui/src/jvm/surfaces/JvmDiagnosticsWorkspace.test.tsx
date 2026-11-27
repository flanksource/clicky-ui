import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { JvmDiagnosticsWorkspace, type JvmDiagnosticsSection } from "./JvmDiagnosticsWorkspace";

const section = (id: string, label: string, count?: number): JvmDiagnosticsSection => ({
  id,
  label,
  ...(count !== undefined ? { count } : {}),
  render: () => <p>{label} body</p>,
});

describe("JvmDiagnosticsWorkspace", () => {
  it("renders only the active section and switches on a tab click", () => {
    const onActiveChange = vi.fn();
    render(<JvmDiagnosticsWorkspace sections={[section("threads", "Threads"), section("mbeans", "MBeans")]} active="threads" onActiveChange={onActiveChange} />);
    expect(screen.getByText("Threads body")).toBeInTheDocument();
    expect(screen.queryByText("MBeans body")).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "MBeans" }));
    expect(onActiveChange).toHaveBeenCalledWith("mbeans");
  });

  it("shows a section's count on its tab and none for sections without one", () => {
    render(<JvmDiagnosticsWorkspace sections={[section("threads", "Threads", 14), section("mbeans", "MBeans")]} active="threads" onActiveChange={() => {}} />);
    expect(screen.getByRole("tab", { name: "Threads 14" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "MBeans" })).toBeInTheDocument();
  });

  // Whether the row scrolls, keeps its underline and keeps tabs at full width is layout: it is
  // asserted in a real browser by the browser-tagged story `ManyTabsScrollAtNarrowWidth`.
  it("keeps every tab of a long section list in order, reachable, with only the active one selected", () => {
    const sections = Array.from({ length: 14 }, (_, index) => section(`s${index}`, `Section ${index}`));
    render(<JvmDiagnosticsWorkspace sections={sections} active="s3" onActiveChange={() => {}} />);
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(sections.map((entry) => entry.label));
    expect(tabs.filter((tab) => tab.getAttribute("aria-selected") === "true").map((tab) => tab.textContent)).toEqual(["Section 3"]);
    expect(screen.getByRole("tabpanel", { name: "Section 3" })).toHaveTextContent("Section 3 body");
  });

  it("falls back to the first section when the active id is unknown", () => {
    render(<JvmDiagnosticsWorkspace sections={[section("threads", "Threads"), section("mbeans", "MBeans")]} active="gone" onActiveChange={() => {}} />);
    expect(screen.getByRole("tab", { name: "Threads" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Threads body")).toBeInTheDocument();
  });

  it("hides a count of zero", () => {
    render(<JvmDiagnosticsWorkspace sections={[section("threads", "Threads", 0)]} active="threads" onActiveChange={() => {}} />);
    expect(screen.getByRole("tab", { name: "Threads" })).toBeInTheDocument();
  });

  it("refuses an empty section list", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<JvmDiagnosticsWorkspace sections={[]} active="" onActiveChange={() => {}} />)).toThrow("at least one section");
    consoleError.mockRestore();
  });
});
