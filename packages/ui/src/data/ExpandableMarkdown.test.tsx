import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("./code-highlight", () => ({
  highlightCode: vi.fn(async () => null),
  highlightToLines: vi.fn(async () => null),
}));

import { ExpandableMarkdown } from "./ExpandableMarkdown";

const RESULT = [
  "**Result:** the five reported violations are fixed.",
  "",
  "**Other files fixed:**",
  "",
  "- `TestTreeNode.tsx`: split into row subcomponents.",
  "- `use-prompts.ts`: ref update moved into an effect.",
  "- `stepKindViews.tsx`: complexity splits.",
].join("\n");

describe("ExpandableMarkdown", () => {
  it("collapses to a single plain-text line with a toggle that is not expanded", () => {
    render(<ExpandableMarkdown text={RESULT} expandLabel="Show full result" collapseLabel="Collapse result" />);

    const toggle = screen.getByRole("button", { name: "Show full result" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByTestId("expandable-markdown-preview")).toHaveTextContent(
      "Result: the five reported violations are fixed. Other files fixed: - TestTreeNode.tsx: split into row subcomponents.",
    );
    expect(screen.getByTestId("expandable-markdown-preview")).toHaveClass("truncate");
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("expands into rendered markdown that scrolls within a bounded height, and collapses again", async () => {
    render(<ExpandableMarkdown text={RESULT} expandLabel="Show full result" collapseLabel="Collapse result" />);

    fireEvent.click(screen.getByRole("button", { name: "Show full result" }));

    const items = await screen.findAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "TestTreeNode.tsx: split into row subcomponents.",
      "use-prompts.ts: ref update moved into an effect.",
      "stepKindViews.tsx: complexity splits.",
    ]);
    expect(screen.getByTestId("expandable-markdown-body")).toHaveClass("overflow-y-auto");
    expect(screen.getByTestId("expandable-markdown-body").className).toMatch(/max-h-/);
    expect(screen.getByRole("button", { name: "Collapse result" })).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(screen.getByRole("button", { name: "Collapse result" }));
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Show full result" })).toHaveAttribute("aria-expanded", "false");
  });

  it("applies the tone class to the collapsed line and the expanded body", async () => {
    render(<ExpandableMarkdown text={RESULT} className="text-amber-700" />);

    expect(screen.getByTestId("expandable-markdown-root")).toHaveClass("text-amber-700");
    fireEvent.click(screen.getByRole("button", { name: "Show full text" }));
    await screen.findAllByRole("listitem");
    expect(screen.getByTestId("expandable-markdown-root")).toHaveClass("text-amber-700");
  });
});
