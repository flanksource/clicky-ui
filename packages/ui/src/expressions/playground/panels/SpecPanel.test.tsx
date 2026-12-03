import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { spec } from "../../lang/index.ts";
import type { GomplateSpec } from "../../lang/index.ts";
import { SpecPanel } from "./SpecPanel.tsx";

// A host catalogue (catalog.Build) links each function into its reference page.
const hostSpec: GomplateSpec = {
  ...spec,
  complete: true,
  cel: {
    ...spec.cel,
    functions: [
      { name: "acme.lookup", namespace: "acme", doc: "Returns the value stored under a key.", docsUrl: "/docs/cel/#acmelookup" },
      { name: "acme.flag", namespace: "acme" },
    ],
  },
};

describe("SpecPanel", () => {
  it("links a function with a reference section and leaves one without as text", () => {
    render(<SpecPanel flavour="cel" spec={hostSpec} />);
    expect(screen.getByRole("link", { name: "acme.lookup" }).getAttribute("href")).toBe("/docs/cel/#acmelookup");
    expect(screen.queryByRole("link", { name: "acme.flag" })).toBeNull();
    expect(screen.getByText("acme.flag")).toBeTruthy();
  });
});
