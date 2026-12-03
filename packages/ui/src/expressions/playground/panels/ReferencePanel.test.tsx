import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReferencePanel } from "./ReferencePanel.tsx";
import { referencePageUrl } from "./referencePageUrl.ts";

const page = "/docs/test-guide/reference/cel/";

describe("referencePageUrl", () => {
  it("asks the page for its embedded, chrome-less form in the playground's theme", () => {
    expect([
      referencePageUrl(page, "dark"),
      referencePageUrl(`${page}?lang=en#mathadd`, "light"),
    ]).toEqual([
      `${page}?embed=&theme=dark`,
      `${page}?lang=en&embed=&theme=light#mathadd`,
    ]);
  });

  it("keeps each URL form as the host wrote it: absolute, root-relative and path-relative", () => {
    expect([
      referencePageUrl("https://docs.example.com/cel/", "light"),
      referencePageUrl("docs/cel/", "light"),
      referencePageUrl("../docs/cel/?embed=1#has", "dark"),
    ]).toEqual([
      "https://docs.example.com/cel/?embed=&theme=light",
      "docs/cel/?embed=&theme=light",
      "../docs/cel/?embed=&theme=dark#has",
    ]);
  });
});

describe("ReferencePanel", () => {
  it("embeds the host's reference page in place of the function table", () => {
    render(<ReferencePanel url={page} title="CEL reference" />);
    const frame = screen.getByTitle("CEL reference");
    expect(frame.tagName).toBe("IFRAME");
    expect(frame.getAttribute("src")).toBe(`${page}?embed=&theme=light`);
    expect(screen.queryByRole("table")).toBeNull();
  });
});
