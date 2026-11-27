import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FilterBar } from "./FilterBar";

describe("FilterBar start-only time range", () => {
  it("passes startOnly from the bar's timeRange to the control: no end input, an end of now", () => {
    const onApply = vi.fn();
    render(<FilterBar timeRange={{ from: "", to: "", startOnly: true, onApply }} />);
    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
    expect(screen.queryByLabelText("Time range to")).toBeNull();
    fireEvent.change(screen.getByLabelText("Time range from"), { target: { value: "now-6h" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(onApply).toHaveBeenCalledExactlyOnceWith("now-6h", "now");
  });

  it("passes startOnly from a date-range filter definition", () => {
    const onApply = vi.fn();
    render(<FilterBar filters={[{ key: "seen", kind: "date-range", label: "Seen", from: "", to: "", startOnly: true, onApply }]} />);
    fireEvent.click(screen.getByRole("button", { name: /seen filter/i }));
    expect(screen.queryByLabelText("Seen to")).toBeNull();
    expect(screen.getByLabelText("Seen from")).toBeInTheDocument();
  });

  it("keeps both inputs when startOnly is absent", () => {
    render(<FilterBar timeRange={{ from: "", to: "", onApply: vi.fn() }} />);
    fireEvent.click(screen.getByRole("button", { name: /time range filter/i }));
    expect(screen.getByLabelText("Time range to")).toBeInTheDocument();
  });
});
