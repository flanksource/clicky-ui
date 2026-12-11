import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { UiCheck } from "../icons";
import { InlineGlyph } from "./InlineGlyph";

describe("InlineGlyph", () => {
  it.each(["1.25em", "0.875rem"])("sits a zero-height %s slot on the baseline and centres the glyph on the cap height", (size) => {
    const { container } = render(<InlineGlyph icon={UiCheck} size={size} />);
    const slot = container.querySelector<HTMLElement>("[data-inline-glyph]");
    expect(slot).toHaveAttribute("aria-hidden", "true");
    expect(slot).toHaveClass("relative", "h-0", "shrink-0", "self-baseline");
    expect(slot?.style.width).toBe(size);
    const anchor = slot?.firstElementChild as HTMLElement;
    expect(anchor).toHaveClass("absolute", "left-0");
    expect(anchor.style.bottom).toBe(`calc(0.5 * (1cap - ${size}))`);
    expect(anchor.querySelector("svg")).toBeInTheDocument();
  });
});
