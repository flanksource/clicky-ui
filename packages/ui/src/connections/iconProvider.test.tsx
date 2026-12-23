import { render, waitFor } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConnectionTypeIcon, FlanksourceIcon } from "./iconProvider";

const pending = (container: HTMLElement) => container.querySelector("svg[data-icon-pending]");
const glyph = (container: HTMLElement) => container.querySelector("svg:not([data-icon-pending]) path");

// The pack is megabytes of source, which a loaded machine takes more than the default 5s to transform.
const PACK_TIMEOUT = 30_000;

// Order matters: the icon pack is loaded once per test file, so the pending states come first.
describe("flanksource icons loaded on demand", () => {
  it("renders a placeholder on the server until the pack is preloaded", () => {
    const html = renderToStaticMarkup(<FlanksourceIcon name="database" size={20} className="shrink-0" />);

    expect(html).toBe('<svg class="shrink-0" aria-hidden="true" data-icon-pending="true" width="1em" height="1em"></svg>');
  });

  it("swaps the placeholder for the named glyph at the same size, and drops it for an unknown name", async () => {
    const box = (container: HTMLElement) => {
      const svg = container.querySelector("svg")!;
      return [svg.getAttribute("width"), svg.getAttribute("height")];
    };
    const known = render(<FlanksourceIcon name="database" size={20} />);
    const unknown = render(<FlanksourceIcon name="NoSuchIcon" />);
    expect(pending(known.container)).not.toBeNull();
    expect(pending(unknown.container)).not.toBeNull();
    const reserved = box(known.container);

    await waitFor(() => expect(glyph(known.container)).not.toBeNull(), { timeout: PACK_TIMEOUT });
    expect(box(known.container)).toEqual(reserved);
    expect(unknown.container).toBeEmptyDOMElement();
  }, PACK_TIMEOUT);

  it("renders glyphs synchronously on the server once preloaded", async () => {
    await FlanksourceIcon.preload();

    expect(renderToStaticMarkup(<ConnectionTypeIcon type="NoSuchType" />)).toContain("<path");
    expect(renderToStaticMarkup(<FlanksourceIcon name="database" size={20} />)).toContain("<path");
    expect(renderToStaticMarkup(<FlanksourceIcon />)).toBe("");
  }, PACK_TIMEOUT);
});
