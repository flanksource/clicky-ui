import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { InspectorTabs } from "./SessionInspector.tabs";
import { inspectorTabs } from "./SessionInspector.tabs.model";

describe("InspectorTabs", () => {
  it("scrolls horizontally without showing a scrollbar or scrolling vertically", () => {
    render(
      <InspectorTabs
        tab="transcript"
        tabs={inspectorTabs(false)}
        onSelect={vi.fn()}
      />,
    );

    const tablist = screen.getByRole("tablist", {
      name: "Session detail view",
    });
    expect(
      [
        "overflow-x-auto",
        "overflow-y-hidden",
        "[scrollbar-width:none]",
        "[&::-webkit-scrollbar]:hidden",
      ].filter((name) => !tablist.classList.contains(name)),
    ).toEqual([]);
  });
});
