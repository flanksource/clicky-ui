import { describe, expect, it } from "vitest";
import gavelFill from "@iconify-icons/ph/gavel-fill";
import gavelLight from "@iconify-icons/ph/gavel-light";
import { GAVEL_FILLED_SVG, GAVEL_SVG } from "./gavel-icon";

const parse = (markup: string) => new DOMParser().parseFromString(markup, "image/svg+xml");

describe("gavel icon markup", () => {
  it("is the Phosphor light and fill gavel as standalone currentColor SVG", () => {
    for (const [markup, icon] of [[GAVEL_SVG, gavelLight], [GAVEL_FILLED_SVG, gavelFill]] as const) {
      const svg = parse(markup).documentElement;
      expect([svg.tagName, svg.getAttribute("viewBox"), svg.getAttribute("xmlns")]).toEqual(["svg", "0 0 256 256", "http://www.w3.org/2000/svg"]);
      expect(svg.innerHTML.replace(/ xmlns="[^"]*"/g, "")).toBe(icon.body);
      expect(markup).toContain('fill="currentColor"');
    }
  });

  it("differs between the outline and the filled gavel", () => {
    expect(GAVEL_SVG).not.toBe(GAVEL_FILLED_SVG);
  });
});
