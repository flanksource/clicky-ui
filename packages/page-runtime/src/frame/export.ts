import postcss from "postcss";

function importConditions(css: string, suffix: string): string {
  let rest = suffix.trim();
  const layer = /^layer(?:\(([^)]+)\))?(?:\s+|$)/.exec(rest);
  if (layer) rest = rest.slice(layer[0].length);
  let supports = "";
  if (rest.startsWith("supports(")) {
    let depth = 1; let index = "supports(".length;
    for (; index < rest.length && depth > 0; index++) {
      if (rest[index] === "(") depth++; else if (rest[index] === ")") depth--;
    }
    if (depth) throw new Error(`HTML export invalid @import supports condition: ${rest}`);
    supports = rest.slice("supports".length, index); rest = rest.slice(index).trim();
  }
  let result = rest ? `@media ${rest} {${css}}` : css;
  if (supports) result = `@supports ${supports} {${result}}`;
  if (layer) result = `@layer ${layer[1] ?? ""} {${result}}`;
  return result;
}

async function assetUrl(url: string): Promise<string> {
  if (url.startsWith("data:")) return url;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTML export asset ${url}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  return `data:${response.headers.get("content-type") ?? "application/octet-stream"};base64,${btoa(binary)}`;
}

const PRIVATE_HOST = /^(?:localhost|.*\.localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|\[::1\]|\[f[cd][0-9a-f]*:.*\])$/i;

// A font any reader can download stays a link: the reader's browser fetches only the
// unicode-range subsets the page uses. Fonts served by the export host are embedded.
function publicUrl(url: URL): boolean {
  return url.protocol === "https:" && url.origin !== location.origin && !PRIVATE_HOST.test(url.hostname);
}

function inFontFace(decl: postcss.Declaration): boolean {
  return decl.parent?.type === "atrule" && (decl.parent as postcss.AtRule).name.toLowerCase() === "font-face";
}

async function inlineCss(options: { css: string; url: string; parents: string[] }): Promise<string> {
  if (options.parents.includes(options.url)) throw new Error(`HTML export cyclic stylesheet import: ${options.url}`);
  const ast = postcss.parse(options.css, { from: options.url });
  const imports: Promise<void>[] = [];
  ast.walkAtRules("import", (rule) => {
    imports.push((async () => {
      const match = /^(?:url\(\s*["']?([^"')]+)["']?\s*\)|["']([^"']+)["'])\s*(.*)$/.exec(rule.params);
      if (!match) throw new Error(`HTML export unsupported @import: ${rule.params}`);
      const url = new URL(match[1] ?? match[2]!, options.url).href;
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTML export stylesheet ${url}: HTTP ${response.status}`);
      const css = await inlineCss({ css: await response.text(), url, parents: [...options.parents, options.url] });
      rule.replaceWith(postcss.parse(importConditions(css, match[3]!)));
    })());
  });
  await Promise.all(imports);
  const assets: Promise<void>[] = [];
  ast.walkDecls((decl) => {
    const urls = [...decl.value.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/g)];
    if (!urls.length) return;
    assets.push((async () => {
      const replacements = await Promise.all(urls.map(async (match) => {
        const target = match[2]!;
        if (target.startsWith("data:") || target.startsWith("#")) return match[0];
        const url = new URL(target, options.url);
        const data = inFontFace(decl) && publicUrl(url) ? url.href : await assetUrl(url.href);
        return `url(${JSON.stringify(data)})`;
      }));
      decl.value = urls.reduceRight((value, match, index) =>
        `${value.slice(0, match.index)}${replacements[index]}${value.slice(match.index! + match[0].length)}`,
      decl.value);
    })());
  });
  await Promise.all(assets);
  return ast.toString();
}

export async function exportHtml(): Promise<string> {
  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  clone.querySelectorAll("script").forEach((node) => node.remove());
  clone.querySelectorAll("[data-page-agent], [data-react-grab]").forEach((node) => node.remove());
  // During an export render (export-page.ts) the live root is hidden and the export compile renders after it.
  const exportRender = clone.querySelector<HTMLElement>("[data-page-runtime-export]");
  if (exportRender) { clone.querySelector("[data-page-runtime-live]")?.remove(); exportRender.removeAttribute("data-page-runtime-export"); exportRender.id = "root"; }
  const links = [...clone.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]')];
  for (const sheet of document.adoptedStyleSheets) {
    const style = document.createElement("style"); style.textContent = [...sheet.cssRules].map((rule) => rule.cssText).join("\n"); clone.querySelector("head")!.append(style);
  }
  const styles = [...clone.querySelectorAll("style")];
  await Promise.all([
    ...links.map(async (link) => {
      const response = await fetch(link.href);
      if (!response.ok) throw new Error(`HTML export stylesheet ${link.href}: HTTP ${response.status}`);
      const style = document.createElement("style");
      style.textContent = await inlineCss({ css: await response.text(), url: link.href, parents: [] });
      link.replaceWith(style);
    }),
    ...styles.map(async (style) => {
      style.textContent = await inlineCss({ css: style.textContent, url: location.href, parents: [] });
    }),
  ]);
  const originals = [...document.images].filter((image) => !image.closest("[data-page-agent], [data-react-grab]") && !(exportRender && image.closest("[data-page-runtime-live]")));
  await Promise.all([...clone.querySelectorAll<HTMLImageElement>("img")].map(async (image, index) => {
    const original = originals[index];
    if (!original) throw new Error("HTML export image disappeared from source document");
    image.src = await assetUrl(original.currentSrc); image.removeAttribute("srcset"); image.removeAttribute("sizes");
  }));
  clone.querySelectorAll("picture source").forEach((source) => source.remove());
  return `<!doctype html>\n${clone.outerHTML}`;
}
