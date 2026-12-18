import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VerticalSplit } from "./VerticalSplit";
import { rowsToPaneHeight } from "./verticalSplitModel";

const legacyKey = "expressions:editor-split";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

function renderSplit(containerHeight: number) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 600, containerHeight),
  );
  return render(
    <VerticalSplit
      storageKey={legacyKey}
      defaultTopHeight={rowsToPaneHeight(14)}
      top="Expression"
      bottom="Input"
    />,
  );
}

describe("VerticalSplit", () => {
  it.each([[400, 298], [600, 366]])("fits the 14-row default into a %ipx container", (height, expected) => {
    renderSplit(height);

    expect(screen.getByRole("separator")).toHaveAttribute("aria-valuenow", String(expected));
  });

  it("migrates a saved two-row height once, while respecting the available space", () => {
    localStorage.setItem(legacyKey, "85");
    const { unmount } = renderSplit(220);
    expect(screen.getByRole("separator")).toHaveAttribute("aria-valuenow", "118");
    expect(localStorage.getItem(legacyKey)).toBe("v2:126");
    unmount();

    renderSplit(400);
    expect(screen.getByRole("separator")).toHaveAttribute("aria-valuenow", "126");
  });
});
