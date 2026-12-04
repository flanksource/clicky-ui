import { render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { CalendarGrid } from "./calendar-grid";

afterEach(() => vi.useRealTimers());

it("shows the current month when an unbounded calendar receives an invalid draft date", () => {
  vi.setSystemTime(new Date(2026, 3, 15, 12));

  render(<CalendarGrid value="2026-13-15" onSelect={vi.fn()} />);

  expect(screen.getByText("April 2026")).toBeVisible();
  expect(screen.getByRole("button", { name: "2026-04-15" })).toBeEnabled();
});
