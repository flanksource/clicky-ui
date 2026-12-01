// @vitest-environment jsdom
import { afterEach, expect, it } from "vitest";
import { mountRoot } from "../src/utils/mount-root.js";

afterEach(() => document.body.replaceChildren());

it("hides the picker overlay host when the page is printed", () => {
  const { host } = mountRoot(".toolbar{color:red}");
  // jsdom leaves this style's sheet null, so the rule is checked as text.
  expect(host.shadowRoot!.querySelector("style")!.textContent).toMatch(/\.toolbar\{color:red\}\s*@media print\{:host\{display:none!important\}\}$/);
});
