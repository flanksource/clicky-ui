import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PathText } from "./PathText";

describe("PathText", () => {
  it("overflows at the start while the path itself reads left to right", () => {
    render(<PathText path="/repo/pkg/cli/session_deliver.go" />);
    const path = screen.getByText("/repo/pkg/cli/session_deliver.go");
    expect(path).toHaveAttribute("dir", "ltr");
    expect(path.parentElement).toHaveAttribute("dir", "rtl");
    expect(path.parentElement).toHaveAttribute("title", "/repo/pkg/cli/session_deliver.go");
    expect(path.parentElement).toHaveClass("truncate", "text-left");
  });
});
