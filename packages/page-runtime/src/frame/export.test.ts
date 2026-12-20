// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { exportHtml } from "./export.ts";

afterEach(() => { document.head.innerHTML = ""; document.body.innerHTML = ""; vi.unstubAllGlobals(); });

it("references public font files instead of embedding them, and embeds fonts the export host serves", async () => {
  const googleCss = [
    "@font-face { font-family: 'Open Sans'; src: url(https://fonts.gstatic.com/s/opensans/latin.woff2) format('woff2'); unicode-range: U+0000-00FF; }",
    "@font-face { font-family: 'Open Sans'; src: url(https://fonts.gstatic.com/s/opensans/cyrillic.woff2) format('woff2'); unicode-range: U+0400-045F; }",
  ].join("\n");
  document.head.innerHTML = [
    "<style>",
    "@import url('https://fonts.googleapis.com/css2?family=Open+Sans');",
    "@font-face { font-family: Local; src: url(/fonts/local.woff2) format('woff2'); }",
    "@font-face { font-family: Private; src: url(http://192.168.1.4/private.woff2) format('woff2'); }",
    ".logo { background: url(https://cdn.example.com/logo.png); }",
    "</style>",
  ].join("");
  document.body.innerHTML = '<main id="root"><h1>Report</h1></main>';
  Object.defineProperty(document, "adoptedStyleSheets", { value: [], configurable: true });
  const fetch = vi.fn(async (url: string) => url.startsWith("https://fonts.googleapis.com/")
    ? new Response(googleCss, { headers: { "content-type": "text/css" } })
    : new Response("bytes", { headers: { "content-type": url.endsWith(".png") ? "image/png" : "font/woff2" } }));
  vi.stubGlobal("fetch", fetch);

  const html = await exportHtml();

  expect({
    fetched: fetch.mock.calls.map(([url]) => url),
    publicFonts: ["latin", "cyrillic"].map((name) => html.includes(`url("https://fonts.gstatic.com/s/opensans/${name}.woff2")`)),
    embeddedFonts: (html.match(/data:font\/woff2;base64/g) ?? []).length,
    embeddedImages: (html.match(/data:image\/png;base64/g) ?? []).length,
  }).toEqual({
    fetched: [
      "https://fonts.googleapis.com/css2?family=Open+Sans",
      new URL("/fonts/local.woff2", location.href).href,
      "http://192.168.1.4/private.woff2",
      "https://cdn.example.com/logo.png",
    ],
    publicFonts: [true, true],
    embeddedFonts: 2,
    embeddedImages: 1,
  });
});

it("exports only page content and never fetches assets from agent or picker hosts", async () => {
  document.body.innerHTML = '<div data-page-agent><img src="/agent.svg"></div><div data-react-grab><img src="/picker.svg"></div><main id="root"><h1>Report</h1><img src="/report.svg"></main>';
  Object.defineProperty(document, "adoptedStyleSheets", { value: [], configurable: true });
  for (const image of document.images) Object.defineProperty(image, "currentSrc", { value: image.src });
  const fetch = vi.fn(async () => new Response(new Blob(["report"], { type: "image/svg+xml" })));
  vi.stubGlobal("fetch", fetch);
  const html = await exportHtml();
  expect({ agent: html.includes("data-page-agent"), picker: html.includes("data-react-grab"), report: html.includes("Report"), assets: fetch.mock.calls }).toEqual({
    agent: false, picker: false, report: true, assets: [[new URL("/report.svg", location.href).href]],
  });
});

it("inlines each URL in a multi-layer declaration in source order", async () => {
  document.head.innerHTML = '<style>.logo { background: url(/first.png), url(/second.png), url(#local); }</style>';
  Object.defineProperty(document, "adoptedStyleSheets", { value: [], configurable: true });
  const fetchAsset = vi.fn(async (url: string) => new Response(
    url.endsWith("/first.png") ? "first" : "second",
    { headers: { "content-type": "image/png" } },
  ));
  vi.stubGlobal("fetch", fetchAsset);

  const html = await exportHtml();

  expect(fetchAsset.mock.calls.map(([url]) => url)).toEqual([
    new URL("/first.png", location.href).href,
    new URL("/second.png", location.href).href,
  ]);
  expect(html).toContain(`url("data:image/png;base64,${btoa("first")}"), url("data:image/png;base64,${btoa("second")}"), url(#local)`);
});
