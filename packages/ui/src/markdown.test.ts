import { expect, it } from "vitest";
import { markdownAttributes } from "./markdown";

it("publishes semantics independently of the target platform", () => {
  expect(markdownAttributes({ kind: "badge", tone: "success", symbol: "✓" })).toEqual({
    "data-markdown-kind": "badge", "data-markdown-tone": "success", "data-markdown-symbol": "✓",
  });
});
