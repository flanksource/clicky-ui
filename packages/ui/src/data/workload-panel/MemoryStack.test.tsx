import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkloadMemoryStack } from "./MemoryStack";
import { workloadPanelExample } from "./fixtures";

const LABEL_WIDTH_PX = 60;
const NARROW_BAR_PX = 300;
const WIDE_BAR_PX = 3000;

function stubWidths(barWidth: number) {
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.tagName === "SPAN" ? LABEL_WIDTH_PX : barWidth;
  });
}

function renderNonHeap() {
  const { jvm, memory } = workloadPanelExample;
  render(<WorkloadMemoryStack label="Non-heap" memory={memory} jvm={jvm} part="nonHeap" />);
  return screen.getByText(/^\d+(\.\d+)? [KMG]B$/, { selector: "span[data-fits]" });
}

describe("WorkloadMemoryStack usage label", () => {
  afterEach(() => vi.restoreAllMocks());

  it("moves the label past the filled segments when the filled part is narrower than the label", () => {
    stubWidths(NARROW_BAR_PX);
    const label = renderNonHeap();

    expect(label).toHaveAttribute("data-fits", "false");
    expect(label.style.left).toMatch(/^calc\(.+% \+ 8px\)$/);
    expect(label).not.toHaveClass("text-white");
  });

  it("keeps the label inside the filled part, in white, when it fits", () => {
    stubWidths(WIDE_BAR_PX);
    const label = renderNonHeap();

    expect(label).toHaveAttribute("data-fits", "true");
    expect(label.style.left).toBe("");
    expect(label).toHaveClass("text-white");
  });
});
